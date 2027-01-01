// Instagram reel tech systems (a) Effects, 2D map view: richer explosions (flipbook fireball, rising smoke plume,
// ember streaks, shock ring, lingering scorch), animated flames + smoke on burning enemies, glowing branched lightning,
// and spark bursts. Procedural canvas textures only (project-authored). Pooled and capped by quality / mobile.
import { fireAtlas2D, smokeAtlas2D, glowSprite, tongueSprite, streakSprite, scorchSprite, ringSprite, crackSprite, splashSprite, clodSprite } from './fxTex2d';
import { cosmeticRandom, hexColor, mixColor, muzzleStarCanvas, paintPiece, popStyle } from '../core/combatFx';
import type { EnemyData } from '../core/types';

type Kind = 'fire' | 'smoke' | 'glow' | 'tongue' | 'streak' | 'shred' | 'confetti' | 'chip' | 'pop' | 'muzzle' | 'tracer' | /** t257: a clod, a drop */ 'bit';
interface P { k: Kind; x: number; y: number; vx: number; vy: number; t: number; life: number; s0: number; s1: number; rot: number; spin: number; col: string; a: number; drag: number; grav: number; delay: number; id: number; follow: number; x2: number; y2: number }
interface D { kind: 'ring' | 'scorch' | 'crack' | 'splash'; col?: string; x: number; y: number; t: number; life: number; r0: number; r1: number; a: number; rot: number }

/** t267: what a gargoyle bleeds (the same as in first person). */
export const BLUE = '#8fa4e0';
export class Fx2D {
  private ps: P[] = []; private pool: P[] = []; private ds: D[] = [];
  cap = 700;
  reduceFlash = false;
  private burns = 0;
  spawned = 0; explosions = 0; arcs = 0;
  private spawn(p: Partial<P> & { k: Kind; x: number; y: number; life: number }) {
    if (this.ps.length >= this.cap) { const i = this.ps.findIndex((q) => q.k === 'smoke'); const [old] = this.ps.splice(i < 0 ? 0 : i, 1); this.recycle(old); }
    const q = this.pool.pop() ?? ({} as P);
    q.k = p.k; q.x = p.x; q.y = p.y; q.vx = p.vx ?? 0; q.vy = p.vy ?? 0; q.t = 0; q.life = p.life; q.s0 = p.s0 ?? 10; q.s1 = p.s1 ?? q.s0;
    q.rot = p.rot ?? 0; q.spin = p.spin ?? 0; q.col = p.col ?? '#ffffff'; q.a = p.a ?? 1; q.drag = p.drag ?? 0; q.grav = p.grav ?? 0; q.delay = p.delay ?? 0;
    q.id = ++this.spawned; q.follow = p.follow ?? 0; q.x2 = p.x2 ?? p.x; q.y2 = p.y2 ?? p.y;
    this.ps.push(q);
    return q;
  }
  private recycle(p: P) { p.follow = 0; p.id = -1; this.pool.push(p); }
  /** Counts by particle kind, for browser tests. */
  kindCounts() { const out: Record<string, number> = {}; for (const p of this.ps) out[p.k] = (out[p.k] ?? 0) + 1; return out; }
  get live() { return this.ps.length + this.ds.length; }
  get particleCount() { return this.ps.length; }

  /** Full explosion at (x, y), radius R (world px). k = quality factor (1 high, lower on mobile). */
  explosion(x: number, y: number, R: number, fire: boolean, dim = 1, k = 1) {
    this.explosions++;
    const q = Math.random, n = (m: number) => Math.max(2, Math.round(m * k));
    this.spawn({ k: 'glow', x, y, life: 0.1, s0: R * 1.4, s1: R * 2.4, col: '#ffe2a0', a: 0.9 * dim });
    this.spawn({ k: 'fire', x, y, life: 0.55 + R / 300, s0: R * 1.3, s1: R * 2.1, rot: q() * 6.28, spin: (q() - 0.5) * 1.2, a: dim < 1 ? 0.75 : 1 });
    const lobes = n(fire ? 6 : 5);
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * 6.28 + q(), d = R * (0.2 + q() * 0.3), sp = R * (1.2 + q());
      this.spawn({ k: 'fire', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.8, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 - R * 0.3, life: 0.4 + q() * 0.3, s0: R * (0.5 + q() * 0.3), s1: R * (0.9 + q() * 0.4), rot: q() * 6.28, spin: (q() - 0.5) * 3, drag: 2.5, delay: q() * 0.05, a: dim < 1 ? 0.75 : 1 });
    }
    // smoke plume: drifts up (screen up = -y), spreads, lingers
    for (let i = 0; i < n(7); i++) {
      const a = q() * 6.28, d = R * q() * 0.45;
      this.spawn({ k: 'smoke', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.6, vx: Math.cos(a) * R * 0.35, vy: -R * (0.5 + q() * 0.6) + Math.sin(a) * R * 0.2, life: 1.5 + q() * 1.1, s0: R * (0.45 + q() * 0.25), s1: R * (1.2 + q() * 0.6), rot: q() * 6.28, spin: (q() - 0.5) * 0.8, drag: 0.9, delay: 0.12 + q() * 0.22, a: 0.7, col: fire ? '#3a3432' : '#5a544e' });
    }
    // dust kicked outward along the ground
    for (let i = 0; i < n(5); i++) {
      const a = (i / n(5)) * 6.28 + q();
      this.spawn({ k: 'smoke', x: x + Math.cos(a) * R * 0.3, y: y + Math.sin(a) * R * 0.25, vx: Math.cos(a) * R * 2.4, vy: Math.sin(a) * R * 1.6, life: 0.8 + q() * 0.4, s0: R * 0.3, s1: R * 0.8, rot: q() * 6.28, drag: 3, a: 0.4, col: '#a08c70' });
    }
    // ember streaks + glowing embers
    for (let i = 0; i < n(14); i++) {
      const a = q() * 6.28, sp = R * (3 + q() * 5);
      this.spawn({ k: 'streak', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.35 + q() * 0.45, s0: Math.max(2, R * 0.05), s1: 1, drag: 1.6, col: '#ffc060' });
    }
    for (let i = 0; i < n(6); i++) {
      const a = q() * 6.28, sp = R * (0.8 + q());
      this.spawn({ k: 'glow', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - R * 0.6, life: 0.9 + q() * 0.7, s0: Math.max(4, R * 0.12), s1: 2, drag: 0.8, col: '#ff8a2a' });
    }
    const maxDecals = this.cap <= 260 ? 16 : 40;
    while (this.ds.length > maxDecals - 2) this.ds.shift();
    {
      this.ds.push({ kind: 'ring', x, y, t: 0, life: 0.4, r0: R * 0.4, r1: R * 2.2, a: 0.8 * dim, rot: 0 });
      if (R >= 28) this.ds.push({ kind: 'scorch', x, y, t: 0, life: 8, r0: R * 1.1, r1: R * 1.15, a: 0.7, rot: q() * 6.28 });
    }
  }

  /** t257: a blow that is no explosion: broken ground and earth, acid, or a giant's foot. */
  blow(x: number, y: number, R: number, look: 'earth' | 'acid' | 'step', k = 1) {
    const q = Math.random, n = (m: number) => Math.max(2, Math.round(m * k)), acid = look === 'acid', small = look === 'step'; while (this.ds.length > (this.cap <= 260 ? 14 : 38)) this.ds.shift();
    this.ds.push({ kind: acid ? 'splash' : 'crack', x, y, t: 0, life: acid ? 5 : small ? 2.5 : 7, r0: R * 0.7, r1: R * (small ? 0.75 : 1.15), a: acid ? 0.92 : small ? 0.45 : 0.8, rot: acid ? (q() - 0.5) * 0.7 /* its light comes from one side */ : q() * 6.28, col: '#86d42a' });
    for (let i = 0, N = n(small ? 6 : 12); i < N; i++) { const a = (i / N) * 6.28 + q() * 0.5, v = R * (acid ? 0.5 : 2.1); this.spawn({ k: 'smoke', x: x + Math.cos(a) * R * 0.35, y: y + Math.sin(a) * R * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.85 - (acid ? R * 0.25 : 0), life: acid ? 1.1 + q() * 0.9 : 0.7 + q() * 0.4, s0: R * 0.3, s1: R * 0.8, rot: q() * 6.28, spin: q() - 0.5, drag: 2.8, a: small ? 0.5 : 0.8, col: acid ? '#b4e070' : i % 2 ? '#c4ab84' : '#8f7a5c', delay: acid ? q() * 0.6 : 0 }); }
    if (!small) for (let i = 0; i < n(acid ? 26 : 22); i++) { const a = q() * 6.28, v = R * (1 + q() * 2.6); this.spawn({ k: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.9, life: 0.35 + q() * 0.4, s0: Math.max(2, R * (acid ? 0.02 + q() * q() * 0.05 : 0.025 + q() * q() * 0.06)), s1: 1.5, drag: 1.8, rot: acid ? a : q() * 6.28, spin: acid ? 0 : (q() - 0.5) * 14, col: acid ? '#8fd42c' : i % 2 ? '#5a4630' : '#7a6448' }); }
  }
  /** t257: dust kicked up behind something fast. */
  dust(x: number, y: number, r: number, vx: number, vy: number) { const q = Math.random; this.spawn({ k: 'smoke', x, y, vx: vx + (q() - 0.5) * 16, vy: vy + (q() - 0.5) * 16, life: 0.5 + q() * 0.35, s0: r * 0.5, s1: r * 1.3, rot: q() * 6.28, drag: 2.4, a: 0.65, col: '#c9b18c' }); }

  /** t267: a drop off something that falls, and the spot where it lands. */
  drip(x: number, y: number, col: string) { const q = Math.random; this.spawn({ k: 'bit', x: x + (q() - 0.5) * 12, y: y + (q() - 0.5) * 12, vx: (q() - 0.5) * 40, vy: 30 + q() * 40, life: 0.35 + q() * 0.3, s0: 1.1 + q() * 1.3, s1: 0.7, drag: 1, rot: 1.57, col }); }
  fell(x: number, y: number, R: number, col: string, k = 1) {
    const q = Math.random, n = (m: number) => Math.max(2, Math.round(m * k)); while (this.ds.length > (this.cap <= 260 ? 14 : 38)) this.ds.shift(); this.ds.push({ kind: 'splash', x, y, t: 0, life: 6, r0: R * 0.5, r1: R * 0.95, a: 0.7, rot: q() * 6.28, col });
    for (let i = 0, N = n(9); i < N; i++) { const a = (i / N) * 6.28 + q() * 0.6; this.dust(x + Math.cos(a) * R * 0.3, y + Math.sin(a) * R * 0.25, R * 0.75, Math.cos(a) * R * 2.2, Math.sin(a) * R * 1.8); }
    for (let i = 0; i < n(12); i++) { const a = q() * 6.28, v = R * (1.2 + q() * 2.6); this.spawn({ k: 'bit', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.9, life: 0.3 + q() * 0.35, s0: 1.2 + q() * 1.8, s1: 0.8, drag: 2, rot: a, col: i % 3 ? col : '#6a5436' }); }
  }
  /** t272: a stream of dragon fire from (x, y) toward `a`, `len` px long, falling `drop` px on the way. Called every frame while it blows. */
  breath(x: number, y: number, a: number, len: number, drop: number, dt: number, k = 1, z = 1) {
    const q = Math.random, n = dt * 75 * k, N = Math.floor(n) + (q() < n % 1 ? 1 : 0); for (let i = 0; i < N; i++) { const b = a + (q() - 0.5) * 0.3, life = 0.34 + q() * 0.12, v = len / life * (0.8 + q() * 0.3); this.spawn({ k: 'fire', x: x + Math.cos(a) * 6, y: y + Math.sin(a) * 6, vx: Math.cos(b) * v, vy: Math.sin(b) * v + drop / life, life, s0: 13 * z, s1: (44 + q() * 26) * z, rot: q() * 6.28, spin: (q() - 0.5) * 7, a: 0.95 }); }
    if (q() < dt * 26 * k) { const s = len * (0.7 + q() * 0.3); this.spawn({ k: 'smoke', x: x + Math.cos(a) * s, y: y + Math.sin(a) * s + drop, vx: (q() - 0.5) * 30, vy: -24 - q() * 20, life: 1 + q() * 0.6, s0: 20 * z, s1: 58 * z, rot: q() * 6.28, spin: q() - 0.5, a: 0.34, col: '#332e2b' }); }
    if (q() < dt * 40 * k) { const s = len * q(), b = q() * 6.28; this.spawn({ k: 'streak', x: x + Math.cos(a) * s, y: y + Math.sin(a) * s + drop * (s / len), vx: Math.cos(b) * 120, vy: Math.sin(b) * 120 - 50, life: 0.3 + q() * 0.3, s0: 2.4, s1: 1, drag: 1.6, col: '#ffb040' }); }
    this.spawn({ k: 'glow', x: x + Math.cos(a) * 14, y: y + Math.sin(a) * 14, life: 0.05, s0: 60 * z, s1: 70 * z, col: '#ff8a2a', a: 0.5 * z });
  }
  /** t282: dark smoke off a wreck. */
  fume(x: number, y: number, r: number) { const q = Math.random; this.spawn({ k: 'smoke', x: x + (q() - 0.5) * r, y: y + (q() - 0.5) * r * 0.7, vx: 8 + q() * 12, vy: -20 - q() * 16, life: 1.6 + q() * 0.9, s0: r * 0.5, s1: r * (1.5 + q() * 0.6), rot: q() * 6.28, spin: q() - 0.5, a: 0.42, col: '#2b2725' }); if (q() < 0.3) this.spawn({ k: 'glow', x: x + (q() - 0.5) * r, y: y + (q() - 0.5) * r, vx: (q() - 0.5) * 20, vy: -24 - q() * 16, life: 0.7 + q() * 0.5, s0: 4, s1: 1, col: '#ff8a2a' }); }
  /** Animated flames + smoke on a burning enemy. Called per frame while it burns. */
  burn(x: number, y: number, w: number, h: number, dt: number, k = 1) {
    if (this.burns >= (this.cap <= 260 ? 8 : 32)) return;
    this.burns++;
    const s = Math.max(14, w * 0.8), q = Math.random;
    if (q() < dt * 26 * k) this.spawn({ k: 'tongue', x: x + (q() - 0.5) * w * 0.6, y: y + h * 0.25, vx: (q() - 0.5) * 10, vy: -s * (1.1 + q() * 0.6), life: 0.35 + q() * 0.2, s0: s * (0.55 + q() * 0.3), s1: s * 0.2, a: 0.85 });
    if (q() < dt * 3 * k) this.spawn({ k: 'smoke', x: x + (q() - 0.5) * w * 0.3, y: y - h * 0.4, vx: (q() - 0.5) * 12, vy: -22 - q() * 10, life: 1.1 + q() * 0.5, s0: s * 0.35, s1: s * 1.0, rot: q() * 6.28, spin: (q() - 0.5), a: 0.3, col: '#3c3836' });
    if (q() < dt * 7) this.spawn({ k: 'glow', x: x + (q() - 0.5) * w * 0.5, y: y, vx: (q() - 0.5) * 20, vy: -30 - q() * 20, life: 0.5 + q() * 0.4, s0: 4, s1: 1, col: '#ff9a30' });
  }

  /** Spark burst where a shot lands (small, cheap). */
  sparks(x: number, y: number, n = 6, col = '#ffd080') {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, sp = 90 + Math.random() * 160; this.spawn({ k: 'streak', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.15 + Math.random() * 0.2, s0: 2.2, s1: 1, drag: 3, col }); }
    this.spawn({ k: 'glow', x, y, life: 0.07, s0: 10, s1: 20, col: '#fff0c0', a: 0.8 });
  }

  /** Counters for the newer cosmetic effects. */
  combat = { pops: 0, bombs: 0, muzzles: 0, tracers: 0, impacts: 0 };
  private followed = new WeakMap<object, { p: P; id: number }>();
  private load() { return this.ps.length / Math.max(1, this.cap); }

  /** Balloon burst: a coloured pressure ring, torn rubber and fluttering confetti. */
  balloonPop(x: number, y: number, d: EnemyData, layer = false, cause = 'normal', shredsOnly = false) {
    const q = cosmeticRandom, style = popStyle(d), low = this.cap <= 260;
    const R = Math.max(12, Math.min(62, d.size * (layer ? 0.4 : 0.5)));
    this.combat.pops++;
    if (style === 'bomb' && !shredsOnly) {
      this.combat.bombs++;
      this.explosion(x, y, 34, true, this.reduceFlash ? 0.45 : 1, low ? 0.5 : 1);
    }
    const col = hexColor(d.color), light = mixColor(col, '#ffffff', 0.55);
    const a0 = q() * 6.28;
    if (!shredsOnly) {
      this.spawn({ k: 'pop', x, y, life: style === 'blimp' ? 0.38 : 0.25, s0: R * 0.65, s1: R * 1.65, col: light, a: 0.95 });
      this.spawn({ k: 'glow', x, y, life: 0.1, s0: R * 1.2, s1: R * 2.0, col, a: 0.65 });
    }
    const load = this.load();
    let n = style === 'blimp' ? 12 : layer ? 5 : 8;
    n = Math.max(2, Math.round(n * (low ? 0.55 : 1) * (load > 0.8 ? 0.35 : load > 0.55 ? 0.65 : 1)));
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * 6.283 + (q() - 0.5) * 0.5, sp = R * (3.2 + q() * 3.4);
      const kind: Kind = style === 'metal' || style === 'ceramic' ? 'chip' : i % 3 === 2 && style !== 'bomb' ? 'confetti' : 'shred';
      const size = Math.max(6, Math.min(22, R * (kind === 'confetti' ? 0.38 : 0.52) * (0.75 + q() * 0.5)));
      const c = kind === 'confetti' ? light : cause === 'ice' ? '#c9f3ff' : cause === 'burn' && i % 2 ? '#4a3b32' : col;
      this.spawn({ k: kind, x: x + Math.cos(a) * R * 0.25, y: y + Math.sin(a) * R * 0.25, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 35,
        life: (style === 'metal' || style === 'ceramic' ? 0.42 : 0.6) + q() * 0.35, s0: size, s1: size * 0.65,
        rot: q() * 6.28, spin: (q() - 0.5) * 14, col: c, a: 1, drag: 3.2, grav: style === 'metal' || style === 'ceramic' ? 150 : 65 });
    }
    if (!shredsOnly && load < 0.8) {
      if (style === 'metal' || cause === 'shock' || cause === 'ice') {
        const c = cause === 'ice' ? '#bfefff' : cause === 'shock' ? '#fff27a' : '#dce6f2';
        for (let i = 0; i < (low ? 2 : 4); i++) { const a = q() * 6.28, sp = 100 + q() * 150; this.spawn({ k: 'streak', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.2 + q() * 0.15, s0: 2, s1: 1, drag: 3, col: c }); }
      } else if (style === 'ceramic') {
        this.spawn({ k: 'smoke', x, y, life: 0.55, s0: R * 0.6, s1: R * 1.5, col: '#a08c70', a: 0.35 });
      } else if (cause === 'burn') {
        this.spawn({ k: 'glow', x, y, vy: -45, life: 0.45, s0: R * 0.7, s1: 2, col: '#ff8a2a', a: 0.8 });
      }
    }
  }

  /** Star muzzle flash pointing from (x, y) along angle. */
  muzzle(x: number, y: number, angle: number, size = 30, col = '#ffd784', heavy = false) {
    this.combat.muzzles++;
    for (const p of this.ps) if (p.k === 'muzzle' && p.follow && (p.x - x) ** 2 + (p.y - y) ** 2 < 42 * 42) return;
    const energy = !/^#(ffd784|ffe08a|fff6d0|ffb35a|ffe9a0|ffc45a)$/i.test(col);
    this.spawn({ k: 'muzzle', x: x + Math.cos(angle) * size * 0.12, y: y + Math.sin(angle) * size * 0.12,
      life: heavy ? 0.13 : 0.09, s0: size * (0.9 + cosmeticRandom() * 0.25), s1: size * 0.55, rot: angle, col: energy ? col : '#fff2c8', a: 1 });
    this.spawn({ k: 'glow', x, y, life: 0.08, s0: size * 0.8, s1: size * 1.15, col: hexColor(col), a: 0.55 });
    if (heavy && this.load() < 0.75) this.spawn({ k: 'smoke', x: x + Math.cos(angle) * 8, y: y + Math.sin(angle) * 8,
      vx: Math.cos(angle) * 28, vy: Math.sin(angle) * 28 - 12, life: 0.55, s0: size * 0.25, s1: size * 0.8, rot: cosmeticRandom() * 6.28, a: 0.4, col: '#5a544e', drag: 2 });
  }

  /** Muzzle flash attached to the barrel of a recoiling tower or troop, kept for this frame in the same pool. */
  attachedMuzzle(x: number, y: number, size: number, angle: number, alpha: number) {
    if (alpha <= 0) return;
    this.attachedCount++;
    // The barrel position is more accurate than the simulation origin: replace a nearby event flash.
    for (let i = this.ps.length - 1; i >= 0; i--) {
      const p = this.ps[i];
      if (p.k === 'muzzle' && !p.follow && (p.x - x) ** 2 + (p.y - y) ** 2 < 42 * 42) { this.pool.push(p); this.ps.splice(i, 1); }
    }
    const key = this.attachKeys.get(this.attachedCount) ?? {};
    this.attachKeys.set(this.attachedCount, key);
    this.follow(key, { k: 'muzzle', x: x + Math.cos(angle) * size * 0.12, y: y + Math.sin(angle) * size * 0.12,
      life: 1, s0: size, s1: size, rot: angle + ((this.attachedCount & 1) ? 0.18 : -0.18), col: '#fff2c8', a: Math.min(1, alpha) });
  }
  private attachedCount = 0;
  private attachKeys = new Map<number, object>();
  get attachedMuzzles() { return this.attachedCount; }

  /** Hitscan tracer: coloured outer glow, bright core and a moving hot head. */
  tracer(x: number, y: number, x2: number, y2: number, col = '#ffe08a', width = 2, dur = 0.1) {
    this.combat.tracers++;
    this.spawn({ k: 'tracer', x, y, x2, y2, life: Math.max(0.07, dur), s0: Math.max(1.2, width), s1: Math.max(0.7, width * 0.6), col: hexColor(col), a: 1 });
  }

  /** A travelling projectile's tracer stays in the pool and follows that projectile. */
  flightTracer(key: object, x: number, y: number, angle: number, length: number, col = '#ffc45a', width = 2) {
    const old = this.followed.get(key);
    if (!old || old.p.id !== old.id || !old.p.follow) this.combat.tracers++;
    this.follow(key, { k: 'tracer', x: x - Math.cos(angle) * length, y: y - Math.sin(angle) * length, x2: x, y2: y, life: 1, s0: width, s1: width, col, a: 0.9 });
  }

  private follow(key: object, init: Partial<P> & { k: Kind; x: number; y: number; life: number }) {
    const old = this.followed.get(key);
    if (old && old.p.id === old.id && old.p.follow !== 0) {
      const p = old.p;
      p.x = init.x; p.y = init.y; p.x2 = init.x2 ?? init.x; p.y2 = init.y2 ?? init.y;
      p.s0 = p.s1 = init.s0 ?? p.s0; p.rot = init.rot ?? 0; p.a = init.a ?? 1; p.col = init.col ?? p.col;
      p.follow = 1; p.t = 0;
      return;
    }
    const p = this.spawn({ ...init, follow: 1 });
    this.followed.set(key, { p, id: p.id });
  }

  /** Small bullet impact: directional chips, a faint flash and a wisp of dust. */
  impact(x: number, y: number, angle = 0, col = '#ffe0a0') {
    this.combat.impacts++;
    const q = cosmeticRandom, n = this.load() > 0.75 ? 1 : this.cap <= 260 ? 2 : 4;
    this.spawn({ k: 'glow', x, y, life: 0.08, s0: 8, s1: 15, col: hexColor(col), a: 0.8 });
    for (let i = 0; i < n; i++) {
      const a = angle + Math.PI + (q() - 0.5) * 2.8, sp = 60 + q() * 130;
      this.spawn({ k: 'streak', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.12 + q() * 0.16, s0: 1.8, s1: 0.8, drag: 3, col: '#ffd080' });
    }
    if (this.load() < 0.65 && this.cap > 260) this.spawn({ k: 'smoke', x, y, vx: -Math.cos(angle) * 12, vy: -10, life: 0.35, s0: 5, s1: 13, rot: q() * 6.28, a: 0.28, col: '#a08c70' });
  }

  beginAttached() { this.attachedCount = 0; }

  update(dt: number) {
    this.burns = 0;
    if (this.ps.length > this.cap) {
      for (const p of this.ps.slice(0, this.ps.length - this.cap)) this.recycle(p);
      this.ps.splice(0, this.ps.length - this.cap);
    }
    let w = 0;
    for (let i = 0; i < this.ps.length; i++) {
      const p = this.ps[i];
      if (p.follow) {
        // Refreshed this frame: keep it. Otherwise its projectile / recoil ended.
        if (p.follow < 0) { this.recycle(p); continue; }
        p.follow = -1; this.ps[w++] = p; continue;
      }
      if (p.delay > 0) { p.delay -= dt; this.ps[w++] = p; continue; }
      p.t += dt; if (p.t >= p.life) { this.recycle(p); continue; }
      if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; }
      p.vy += p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
      this.ps[w++] = p;
    }
    this.ps.length = w;
    for (let i = this.ds.length - 1; i >= 0; i--) { this.ds[i].t += dt; if (this.ds[i].t >= this.ds[i].life) this.ds.splice(i, 1); }
  }

  /** t257: broken ground and wet pools, laid before anything that stands on them. */
  drawMarks(c: CanvasRenderingContext2D) {
    for (const d of this.ds) if (d.kind === 'crack' || d.kind === 'splash') {
      const u = d.t / d.life, s = d.r0 + (d.r1 - d.r0) * Math.min(1, u * 14); c.globalAlpha = d.a * (u < 0.6 ? 1 : (1 - u) / 0.4); c.save(); c.translate(d.x, d.y); c.rotate(d.rot); c.drawImage(d.kind === 'crack' ? crackSprite() : splashSprite(d.col ?? '#86d42a'), -s, -s, s * 2, s * 2); c.restore();
    }
    c.globalAlpha = 1;
  }

  /** Ground layer: scorch marks and shock rings. */
  drawGround(c: CanvasRenderingContext2D) {
    for (const d of this.ds) { if (d.kind === 'crack' || d.kind === 'splash') continue;
      const u = d.t / d.life;
      if (d.kind === 'scorch') {
        c.globalAlpha = d.a * (u < 0.7 ? 1 : (1 - u) / 0.3); const s = d.r0 + (d.r1 - d.r0) * Math.min(1, u * 8);
        c.save(); c.translate(d.x, d.y); c.rotate(d.rot); c.scale(1, 0.8); c.drawImage(scorchSprite(), -s, -s, s * 2, s * 2); c.restore();
      } else {
        const s = d.r0 + (d.r1 - d.r0) * (1 - (1 - u) ** 2);
        c.globalAlpha = d.a * (1 - u) ** 1.5; c.save(); c.globalCompositeOperation = 'lighter'; c.translate(d.x, d.y); c.scale(1, 0.8); c.drawImage(ringSprite(), -s, -s, s * 2, s * 2); c.restore();
      }
    }
    c.globalAlpha = 1;
  }

  draw(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
    const dim = this.reduceFlash ? 0.55 : 1;
    for (const p of this.ps) if (p.k === 'bit' && p.delay <= 0 && p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1) { const u = p.t / p.life; c.globalAlpha = p.a * Math.min(1, (1 - u) * 3); const q = (p.s0 + (p.s1 - p.s0) * u) * (1 + Math.sin(u * Math.PI) * 0.7) * 1.25; c.save(); c.translate(p.x, p.y); c.rotate(p.rot); const wet = p.col === '#8fd42c' || p.col === BLUE; if (wet) c.scale(1.5, 1); c.drawImage(clodSprite(p.col, wet), -q, -q, q * 2, q * 2); c.restore(); } // t257: bigger in mid air
    // smoke first (normal blend), then additive light
    for (const p of this.ps) {
      if (p.k !== 'smoke' || p.delay > 0 || p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * u, fr = u * 15, f0 = Math.floor(fr), atlas = smokeAtlas2D();
      c.globalAlpha = p.a * (u < 0.15 ? u / 0.15 : 1) * (1 - u) ** 1.2;
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
      tinted(c, atlas, f0, s, p.col, false);
      if (f0 < 15 && fr - f0 > 0.01) { c.globalAlpha *= 1; tinted(c, atlas, f0 + 1, s, p.col, false, fr - f0); }
      c.restore();
    }
    c.globalCompositeOperation = 'source-over';
    for (const p of this.ps) {
      if ((p.k !== 'shred' && p.k !== 'confetti' && p.k !== 'chip' && p.k !== 'pop') || p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * u;
      if (p.k === 'pop') {
        c.globalAlpha = p.a * (1 - u) * (this.reduceFlash ? 0.55 : 1);
        c.strokeStyle = p.col; c.lineWidth = Math.max(1, 3.5 * (1 - u));
        c.beginPath(); c.arc(p.x, p.y, s, 0, 6.283); c.stroke();
        continue;
      }
      c.globalAlpha = p.a * (u < 0.65 ? 1 : (1 - u) / 0.35);
      const flutter = 0.3 + 0.7 * Math.abs(Math.cos(p.t * 11 + p.rot * 0.3));
      c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1, flutter);
      c.drawImage(pieceSprite(p.k, p.col), -s / 2, -s / 2, s, s); c.restore();
    }
    c.globalCompositeOperation = 'lighter';
    for (const p of this.ps) {
      if (p.k === 'smoke' || p.k === 'bit' || p.k === 'shred' || p.k === 'confetti' || p.k === 'chip' || p.k === 'pop' || p.delay > 0 || p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * u;
      if (p.k === 'fire') {
        const fr = u * 15, f0 = Math.floor(fr), at = fireAtlas2D();
        c.globalAlpha = p.a * (u < 0.06 ? u / 0.06 : 1) * dim;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot);
        frame(c, at, f0, s, 1); if (f0 < 15) frame(c, at, f0 + 1, s, fr - f0);
        c.restore();
      } else if (p.k === 'tongue') {
        c.globalAlpha = p.a * (1 - u * u) * dim; c.save(); c.translate(p.x, p.y); c.rotate(Math.sin(p.t * 18 + p.s0) * 0.15);
        c.drawImage(tongueSprite(), -s * 0.35, -s * 1.3, s * 0.7, s * 1.3); c.restore();
      } else if (p.k === 'muzzle') {
        c.globalAlpha = p.a * (p.follow ? 0.9 : 1 - u * u) * dim;
        c.save(); c.translate(p.x, p.y); c.rotate(p.rot); c.scale(1.2, 0.85);
        c.drawImage(muzzleSprite(p.col), -s / 2, -s / 2, s, s); c.restore();
      } else if (p.k === 'tracer') {
        const dx = p.x2 - p.x, dy = p.y2 - p.y, L = Math.hypot(dx, dy);
        if (L < 0.5) continue;
        const head = p.follow ? 1 : Math.min(1, 0.55 + u * 1.8);
        const tail = p.follow ? 0 : Math.max(0, u * 1.15 - 0.15);
        const ax = p.x + dx * tail, ay = p.y + dy * tail, bx = p.x + dx * head, by = p.y + dy * head;
        const seg = Math.max(1, Math.hypot(bx - ax, by - ay)), fade = p.follow ? 1 : 1 - u * u;
        c.save(); c.translate(bx, by); c.rotate(Math.atan2(dy, dx) + Math.PI / 2);
        // Streak texture runs from bright head (top) to transparent tail (bottom).
        c.globalAlpha = p.a * fade * 0.55 * dim;
        c.drawImage(tracerSprite(p.col), -s * 2.2, -seg * 0.03, s * 4.4, seg);
        c.globalAlpha = p.a * fade * 0.95 * dim;
        c.drawImage(tracerSprite('#ffffff'), -s * 0.65, -seg * 0.03, s * 1.3, seg);
        c.restore();
        const g = Math.max(5, s * 3.5);
        c.globalAlpha = p.a * fade * 0.75 * dim; c.drawImage(glowSprite(p.col), bx - g / 2, by - g / 2, g, g);
      } else if (p.k === 'streak') {
        const sp = Math.hypot(p.vx, p.vy), len = Math.max(4, Math.min(26, sp * 0.07));
        c.globalAlpha = p.a * (1 - u) * dim; c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(p.vy, p.vx) + Math.PI / 2);
        c.drawImage(streakSprite(), -s, -len * 0.2, s * 2, len); c.restore();
      } else {
        c.globalAlpha = p.a * (1 - u) * dim; const g = glowSprite(p.col); c.drawImage(g, p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
  }
}

const TILE = 64;
function frame(c: CanvasRenderingContext2D, at: HTMLCanvasElement, f: number, s: number, alpha: number) {
  const prev = c.globalAlpha; c.globalAlpha = prev * alpha;
  c.drawImage(at, (f % 4) * TILE, ((f / 4) | 0) * TILE, TILE, TILE, -s / 2, -s / 2, s, s);
  c.globalAlpha = prev;
}
const tintCache = new Map<string, HTMLCanvasElement>();
function tinted(c: CanvasRenderingContext2D, at: HTMLCanvasElement, f: number, s: number, col: string, _add: boolean, alpha = 1) {
  let t = tintCache.get(col);
  if (!t) {
    t = document.createElement('canvas'); t.width = at.width; t.height = at.height; const x = t.getContext('2d')!;
    x.drawImage(at, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, t.width, t.height);
    x.globalCompositeOperation = 'destination-in'; x.drawImage(at, 0, 0); tintCache.set(col, t);
  }
  frame(c, t, f, s, alpha);
}

/** Branched lightning bolt between two points (2D). Deterministic-ish per call, re-jittered every frame. */
export function drawLightning2D(c: CanvasRenderingContext2D, x: number, y: number, x2: number, y2: number, w: number, fade: number, dim = 1, branches = true) {
  const L = Math.hypot(x2 - x, y2 - y), n = Math.max(4, Math.min(12, Math.round(L / 14)));
  const dx = (x2 - x) / L || 0, dy = (y2 - y) / L || 0, nx = -dy, ny = dx, jit = Math.min(14, 4 + L * 0.08);
  const pts: [number, number][] = [[x, y]];
  for (let i = 1; i < n; i++) { const t = i / n, j = (Math.random() - 0.5) * 2 * jit; pts.push([x + (x2 - x) * t + nx * j, y + (y2 - y) * t + ny * j]); }
  pts.push([x2, y2]);
  const path = (ps: [number, number][]) => { c.beginPath(); c.moveTo(ps[0][0], ps[0][1]); for (let i = 1; i < ps.length; i++) c.lineTo(ps[i][0], ps[i][1]); c.stroke(); };
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round'; c.lineCap = 'round';
  c.globalAlpha = 0.22 * fade * dim; c.strokeStyle = '#4aa8ff'; c.lineWidth = w * 5; path(pts);
  c.globalAlpha = 0.55 * fade * dim; c.strokeStyle = '#8fd4ff'; c.lineWidth = w * 2.2; path(pts);
  c.globalAlpha = 0.95 * fade * dim; c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1, w * 0.7); path(pts);
  if (branches) for (let i = 1; i < pts.length - 1; i++) {
    if (Math.random() > 0.35) continue;
    const [bx, by] = pts[i], side = Math.random() < 0.5 ? 1 : -1, len = 8 + Math.random() * 16;
    const bp: [number, number][] = [[bx, by]]; let cx = bx, cy = by;
    for (let k = 0; k < 3; k++) { cx += (nx * side * 0.8 + dx * 0.5 + (Math.random() - 0.5) * 0.5) * len / 3; cy += (ny * side * 0.8 + dy * 0.5 + (Math.random() - 0.5) * 0.5) * len / 3; bp.push([cx, cy]); }
    c.globalAlpha = 0.35 * fade * dim; c.strokeStyle = '#6cbcff'; c.lineWidth = w * 1.6; path(bp);
    c.globalAlpha = 0.7 * fade * dim; c.strokeStyle = '#e8f8ff'; c.lineWidth = Math.max(0.8, w * 0.4); path(bp);
  }
  // impact glow at the target and a flash at the source
  const g = glowSprite('#9fdcff'); c.globalAlpha = 0.9 * fade * dim; c.drawImage(g, x2 - 16, y2 - 16, 32, 32); c.globalAlpha = 0.6 * fade * dim; c.drawImage(g, x - 10, y - 10, 20, 20);
  c.restore(); c.globalAlpha = 1;
}

const pieces = new Map<string, HTMLCanvasElement>();
const muzzleCache = new Map<string, HTMLCanvasElement>();
const tracerCache = new Map<string, HTMLCanvasElement>();
function remember(m: Map<string, HTMLCanvasElement>, key: string, c: HTMLCanvasElement) {
  if (m.size >= 192) m.delete(m.keys().next().value as string);
  m.set(key, c); return c;
}
function pieceSprite(k: string, col: string) {
  const key = k + col, hit = pieces.get(key); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!;
  paintPiece(x, 64, k === 'shred' ? 0 : k === 'confetti' ? 1 : 2);
  x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, 64, 64);
  // Restore the shape's alpha after multiplying.
  const mask = document.createElement('canvas'); mask.width = mask.height = 64;
  paintPiece(mask.getContext('2d')!, 64, k === 'shred' ? 0 : k === 'confetti' ? 1 : 2);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(mask, 0, 0);
  return remember(pieces, key, c);
}
function tintedCopy(src: HTMLCanvasElement, col: string) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0); return c;
}
function muzzleSprite(col: string) {
  if (col === '#fff2c8') return muzzleStarCanvas();
  return muzzleCache.get(col) ?? remember(muzzleCache, col, tintedCopy(muzzleStarCanvas(), col));
}
function tracerSprite(col: string) {
  const hit = tracerCache.get(col); if (hit) return hit;
  const c = document.createElement('canvas'); c.width = 16; c.height = 128; const x = c.getContext('2d')!;
  const img = x.createImageData(16, 128);
  const n = parseInt(hexColor(col).slice(1), 16);
  for (let py = 0; py < 128; py++) for (let px = 0; px < 16; px++) {
    const u = Math.abs((px + 0.5) / 16 * 2 - 1), t = (py + 0.5) / 128, i = (py * 16 + px) * 4;
    img.data[i] = (n >> 16) & 255; img.data[i + 1] = (n >> 8) & 255; img.data[i + 2] = n & 255;
    img.data[i + 3] = 255 * (1 - u) ** 1.3 * Math.min(1, t * 30 + 0.3) * (1 - t) ** 0.65;
  }
  x.putImageData(img, 0, 0);
  return remember(tracerCache, col, c);
}
