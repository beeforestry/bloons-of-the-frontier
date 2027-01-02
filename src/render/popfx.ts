// t135 Part 2: cosmetic 2D physics effects (Matter.js, MIT) — purely visual, never touches the sim.
//  - Pop shards: when a balloon layer pops / an enemy dies, a few coloured shards fly out and bounce off the structures
//    on the map (rocks, logs, HQ / pads, OSM building footprints, barriers, props) simulated by Matter.js.
//  - Structure damage: projectiles that vanish next to a rock / log / building / barrier leave a chip + scorch decal on it.
//    Decals fade over ~25 s. Capped; mobile / low quality use fewer shards and decals.
import { spins } from '../game/wings';
import { topples } from '../game/armaMind';
import { dropsOver } from '../game/chupaMind';
import { ownDeath } from '../game/bossFall';
import Matter from 'matter-js';
import type { Game } from '../game/Game';
import type { DeathEvent } from '../systems/Deaths';
import type { Projectile } from '../entities/Projectile';

interface Shard { b: Matter.Body; t: number; life: number; r: number; color: string; spin: number }
interface Mark { x: number; y: number; r: number; a: number; t: number; life: number; seed: number; kind: 'chip' | 'scorch' }
type Solid = { kind: 'circle'; x: number; y: number; r: number } | { kind: 'box'; x: number; y: number; hw: number; hh: number } | { kind: 'poly'; pts: [number, number][] };

export class PopFx {
  engine: Matter.Engine | null = null;
  shards: Shard[] = [];
  marks: Mark[] = [];
  solids: Solid[] = [];
  private solidKey = '';
  private cursor = 0;
  private prev = new Map<Projectile, { x: number; y: number }>();
  cap = 90; markCap = 70;
  stats = { shards: 0, bounces: 0, marks: 0, ready: false };
  constructor() {
    try { this.engine = Matter.Engine.create({ gravity: { x: 0, y: 0 } }); this.stats.ready = true; Matter.Events.on(this.engine, 'collisionStart', (ev) => { for (const pr of ev.pairs) if (pr.bodyA.isStatic !== pr.bodyB.isStatic) this.stats.bounces++; }); } catch (e) { console.warn('[popfx] matter init failed', e); }
  }

  private rebuildSolids(g: Game) {
    const key = `${g.map.id}:${g.obstacles.length}:${g.buildings.length}:${g.barriers?.length ?? 0}:${g.blocks.ver}`;
    if (key === this.solidKey || !this.engine) return;
    this.solidKey = key;
    const w = this.engine.world;
    for (const b of Matter.Composite.allBodies(w)) if (b.isStatic) Matter.Composite.remove(w, b);
    const S: Solid[] = [];
    for (const o of g.obstacles) if (o.alive) S.push({ kind: 'circle', x: o.x, y: o.y, r: o.kind === 'rock' ? 30 : 16 });
    for (const b of g.buildings) if (b.alive) { const h = b.isHQ ? 70 : 40; S.push({ kind: 'box', x: b.x, y: b.y, hw: h, hh: h }); }
    for (const b of g.barriers ?? []) S.push({ kind: 'circle', x: b.x, y: b.y, r: 22 });
    for (const p of g.props) if (!p.gone) S.push({ kind: 'circle', x: p.x, y: p.y, r: 18 });
    for (const [i, b] of (g.map.blocks ?? []).entries()) {
      if (g.blocks.of('osm', i)?.down) continue; // rubble by now
      const P = (b.kind === 'pavilion' ? b.rect : b.poly) as [number, number][];
      if (b.kind === 'ruin' || b.kind === 'magazine') { // wall ring: one thin box per edge
        for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; const len = Math.hypot(c[0] - a[0], c[1] - a[1]); const body = Matter.Bodies.rectangle((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, len, 8, { isStatic: true, angle: Math.atan2(c[1] - a[1], c[0] - a[0]) }); Matter.Composite.add(w, body); }
      }
      S.push({ kind: 'poly', pts: P });
      if (b.kind !== 'ruin') { try { const body = Matter.Bodies.fromVertices(P.reduce((s, p) => s + p[0], 0) / P.length, P.reduce((s, p) => s + p[1], 0) / P.length, [P.map(([x, y]) => ({ x, y }))], { isStatic: true }); if (body) Matter.Composite.add(w, body); } catch { /* degenerate outline */ } }
    }
    for (const s of S) {
      if (s.kind === 'circle') Matter.Composite.add(w, Matter.Bodies.circle(s.x, s.y, s.r, { isStatic: true }));
      else if (s.kind === 'box') Matter.Composite.add(w, Matter.Bodies.rectangle(s.x, s.y, s.hw * 2, s.hh * 2, { isStatic: true }));
    }
    this.solids = S;
  }

  /** Solid structure at (x, y) within pad px? returns a point on it (for decals). */
  private nearSolid(g: Game, x: number, y: number, pad: number): boolean {
    for (const o of g.obstacles) if (o.alive && Math.hypot(o.x - x, o.y - y) < (o.kind === 'rock' ? 34 : 20) + pad) return true;
    for (const b of g.buildings) if (b.alive) { const h = b.isHQ ? 72 : 42; if (Math.abs(b.x - x) < h + pad && Math.abs(b.y - y) < h + pad) return true; }
    for (const b of g.barriers ?? []) if (Math.hypot(b.x - x, b.y - y) < 24 + pad) return true;
    if (g.map.blocks?.length && g.blocks.depth(x, y) > -pad * (g.map.mpp ?? 0.05)) return true;
    return false;
  }

  consume(g: Game, inView: (x: number, y: number) => boolean, low: boolean, whole?: Set<number>) {
    this.rebuildSolids(g);
    if (this.cursor > g.deathSeq) this.cursor = 0;
    for (const d of g.deaths) {
      if (d.seq <= this.cursor) continue;
      this.cursor = d.seq;
      if (inView(d.x, d.y) && d.id !== 'rift_carrier' && !spins(d) && !topples(d) && !dropsOver(d) && !ownDeath(d) && !whole?.has(d.seq)) this.pop(g, d, low);
      // explosion kills scorch nearby structures
      if (d.cause === 'boom' && this.nearSolid(g, d.x, d.y, 40)) this.mark(d.x, d.y, 'scorch', low);
    }
    this.cursor = Math.max(this.cursor, g.deathSeq);
    // projectile impacts on structures
    const now = new Map<Projectile, { x: number; y: number }>();
    for (const p of g.projectiles) now.set(p, { x: p.x, y: p.y });
    for (const [p, at] of this.prev) if (!now.has(p) && this.nearSolid(g, at.x, at.y, 10)) this.mark(at.x, at.y, Math.random() < 0.5 ? 'chip' : 'scorch', low);
    this.prev = now;
  }

  private pop(g: Game, d: DeathEvent, low: boolean) {
    if (!this.engine) return;
    const bloon = /^(red|blue|green|yellow|pink|purple|black|white|lead|zebra|rainbow|ceramic|moab|bfb|zomg|ddt|bad)/.test(d.id) || d.layer;
    let n = d.layer ? 4 : bloon ? 6 : 3; if (d.boss) n += 4; if (d.id === 'mirror') n = 14; // t270: broken glass
    if (d.cause === 'boom') n += 2;
    if (low) n = Math.max(1, Math.ceil(n / 3));
    const col = d.id === 'mirror' ? '#dfe6f2' : BLOON_COLORS[d.id] ?? (bloon ? '#e0507a' : '#8a6a3a');
    for (let i = 0; i < n; i++) {
      if (this.shards.length >= this.cap) { const s = this.shards.shift()!; Matter.Composite.remove(this.engine.world, s.b); }
      const a = Math.atan2(d.dy, d.dx) + (Math.random() - 0.5) * 4.2, sp = 3 + Math.random() * 5, r = 2.5 + Math.random() * 3.5;
      const b = Matter.Bodies.polygon(d.x, d.y, 3 + (i % 3), r * 1.6, { restitution: 0.7, friction: 0.05, frictionAir: 0.05 });
      Matter.Body.setVelocity(b, { x: Math.cos(a) * sp, y: Math.sin(a) * sp });
      Matter.Composite.add(this.engine.world, b);
      this.shards.push({ b, t: 0, life: 1.1 + Math.random() * 0.7, r, color: Math.random() < 0.3 ? '#ffffff' : col, spin: 0 });
      this.stats.shards++;
    }
  }

  private mark(x: number, y: number, kind: 'chip' | 'scorch', low: boolean) {
    const cap = low ? Math.ceil(this.markCap / 3) : this.markCap;
    if (this.marks.some((m) => (m.x - x) ** 2 + (m.y - y) ** 2 < 100 && m.t < 2)) return;
    if (this.marks.length >= cap) this.marks.shift();
    this.marks.push({ x, y, r: 7 + Math.random() * 6, a: Math.random() * 6.28, t: 0, life: 25, seed: Math.random() * 1000, kind });
    this.stats.marks++;
  }

  update(dt: number) {
    if (this.engine && this.shards.length) {
      // round UP so every sub-step stays <= 16.67 ms (Matter tunnels / warns above that); 50 ms cap -> at most 3 steps
      const ms = Math.min(dt, 0.05) * 1000, steps = Math.max(1, Math.ceil(ms / (1000 / 60) - 1e-6));
      for (let i = 0; i < steps; i++) Matter.Engine.update(this.engine, ms / steps);
    }
    for (let i = 0; i < this.shards.length;) {
      const s = this.shards[i]; s.t += dt;
      if (s.t >= s.life) { Matter.Composite.remove(this.engine!.world, s.b); this.shards[i] = this.shards[this.shards.length - 1]; this.shards.pop(); continue; }
      i++;
    }
    for (let i = 0; i < this.marks.length;) { const m = this.marks[i]; m.t += dt; if (m.t >= m.life) { this.marks[i] = this.marks[this.marks.length - 1]; this.marks.pop(); continue; } i++; }
  }

  drawMarks(c: CanvasRenderingContext2D) {
    for (const m of this.marks) {
      const f = m.t / m.life, alpha = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3;
      c.save(); c.translate(m.x, m.y); c.rotate(m.a);
      if (m.kind === 'scorch') {
        const gr = c.createRadialGradient(0, 0, 1, 0, 0, m.r * 1.6); gr.addColorStop(0, `rgba(12,9,7,${0.62 * alpha})`); gr.addColorStop(0.6, `rgba(30,22,16,${0.38 * alpha})`); gr.addColorStop(1, 'rgba(30,22,16,0)');
        c.fillStyle = gr; c.beginPath(); c.arc(0, 0, m.r * 1.6, 0, Math.PI * 2); c.fill();
      }
      // chips: small light fracture flecks and cracks
      c.strokeStyle = `rgba(235,225,200,${0.75 * alpha})`; c.lineWidth = 1.2;
      for (let k = 0; k < 4; k++) { const a = m.seed + k * 1.57, L = m.r * (0.5 + ((m.seed * (k + 1)) % 1) * 0.7); c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * L, Math.sin(a) * L); c.lineTo(Math.cos(a + 0.5) * L * 0.8, Math.sin(a + 0.5) * L * 0.8); c.stroke(); }
      c.fillStyle = `rgba(210,198,170,${0.6 * alpha})`; c.beginPath(); c.arc(0, 0, m.r * 0.28, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }

  drawShards(c: CanvasRenderingContext2D) {
    for (const s of this.shards) {
      const f = s.t / s.life, alpha = f < 0.6 ? 1 : 1 - (f - 0.6) / 0.4;
      c.save(); c.translate(s.b.position.x, s.b.position.y); c.rotate(s.b.angle);
      c.globalAlpha = alpha; c.fillStyle = s.color; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.8;
      c.beginPath(); const v = s.b.vertices; c.moveTo(v[0].x - s.b.position.x, v[0].y - s.b.position.y); for (let k = 1; k < v.length; k++) c.lineTo(v[k].x - s.b.position.x, v[k].y - s.b.position.y); c.closePath(); c.fill(); c.stroke();
      c.restore();
    }
    c.globalAlpha = 1;
  }
}

const BLOON_COLORS: Record<string, string> = { red: '#f0443e', blue: '#3f86f0', green: '#43b84a', yellow: '#f5d33a', pink: '#f27ac4', purple: '#9a55d8', black: '#3a3a3f', white: '#eeeeee', lead: '#6b7280', zebra: '#d8d8d8', rainbow: '#f08a3a', ceramic: '#d9c7a8' };
