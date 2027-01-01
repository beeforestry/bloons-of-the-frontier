// Seabirds: flocks of gulls that follow the coast, glide, beat their wings, circle over a spot and scatter when something blows up near them.
// Only for the eye: every screen flies its own (nothing is sent or saved, no rule asks about them, they use their own dice, so a match plays out
// the same without them). They move with the picture, not with the match clock: three times the speed doesn't make them frantic.
// The map (render/gullsFx.ts) and first person (fps/gulls3d.ts) draw the same birds. Everything here is in metres.
import type { Game } from './Game';
import { groundH } from '../data/terrain';
import type { MapDef } from '../data/maps';

const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
export const GULL = {
  /** birds in each flock, [least, most]: desktop, phone */ flocks: [[11, 15], [8, 11], [6, 9], [2, 3]] as [number, number][], phone: [[7, 9], [4, 6], [2, 3]] as [number, number][],
  /** m/s */ speed: 9, slow: 6, fast: 12.5, flee: 17, /** m above the sea, the lowest over land */ low: 9, high: 19, over: 8,
  /** how far (m) a blast of r metres is feared: near + r * times, at most `most`; smaller ones than `least` don't bother them */ near: 9, times: 2.6, most: 95, least: 1.6,
  /** s: how long one flees, and how long that stretch of the coast is avoided */ panic: 3.4, sore: 24, /** at this much night they have gone to their roosts; they are back below the second */ dusk: 0.45, dawn: 0.3,
} as const;

export interface Gull { /** m */ x: number; y: number; /** m above sea level */ z: number; vx: number; vy: number; vz: number; /** rad */ ang: number; /** rad: right side down */ bank: number; /** rad: nose up */ pitch: number; /** wing beat: counts up, and 0 gliding .. 1 beating */ beat: number; amp: number;
  /** the ground below it (m), smoothed: cliffs don't make its shadow jump on the map */ gh: number; /** s left of fleeing, and until it notices */ panic: number; wait: number; fx: number; fy: number; /** its place in the flock */ ox: number; oy: number; oz: number; /** its own size and temper, 0..1 */ k: number; flap: boolean; flapT: number }
export interface Flock { /** where it heads from and to (m) */ x: number; y: number; a: number; z: number; to: [number, number]; /** circling: s left, and which way */ ring: number; turn: number; /** how far apart they fly, 1 = close */ loose: number; away: boolean; gone: boolean; birds: Gull[] }

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
const coasts = new WeakMap<MapDef, [number, number][]>();
/** Places over the coast (m): water up to 26 m from land, land up to 12 m from the water. */
export function coastOf(map: MapDef, wet: (x: number, y: number) => boolean): [number, number][] {
  const got = coasts.get(map); if (got) return got; const S = map.mpp ?? 0.05, cell = 6, w = Math.floor((map.width * S) / cell), h = Math.floor((map.height * S) / cell), at = new Uint8Array(w * h), out: [number, number][] = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) at[j * w + i] = wet(((i + 0.5) * cell) / S, ((j + 0.5) * cell) / S) ? 1 : 0;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const me = at[j * w + i], r = me ? 4 : 2; let edge = false; for (let b = -r; b <= r && !edge; b++) for (let a = -r; a <= r; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < w && y < h && a * a + b * b <= r * r + 1 && at[y * w + x] !== me) { edge = true; break; } } if (edge) out.push([(i + 0.5) * cell, (j + 0.5) * cell]); }
  coasts.set(map, out); return out;
}

export class Gulls {
  flocks: Flock[] = []; /** blasts they heard of: for the tests */ scares = 0;
  private seed: number; private last = -1; private coast: [number, number][] | null = null; private heard: [number, number, number][] = []; private sore: { x: number; y: number; r: number; t: number }[] = []; private eye: [number, number] | null = null; private eyeT = 0;
  constructor(private g: Game, private phone = PHONE, seed = (Date.now() ^ 0x5eab12d) >>> 0) { this.seed = seed; }
  private rnd() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  private get S() { return this.g.map.mpp ?? 0.05; }
  private get W() { return this.g.map.width * this.S; }
  private get H() { return this.g.map.height * this.S; }
  /** First person looks from here (m): now and then a flock comes by. */
  look(x: number, y: number) { this.eye = [x, y]; this.eyeT = 1; }
  /** Something blew up at x, y (map px), r px wide. */
  blast(x: number, y: number, r: number) { const S = this.S, R = r * S; if (R < GULL.least || this.heard.length > 11) return; this.heard.push([x * S, y * S, Math.min(GULL.most, GULL.near + R * GULL.times)]); }
  /** Called by whichever view draws them; asked twice for the same picture it does nothing. */
  advance(now = performance.now()) {
    const dt = Math.min(0.1, (now - this.last) / 1000), first = this.last < 0; if (!first && dt < 0.001) return; this.last = now; if (!this.g.map.terrain) return;
    if (!this.coast) { this.coast = coastOf(this.g.map, (x, y) => this.g.isWaterAt(x, y)); if (this.coast.length > 40) this.begin(); } if (first || this.g.paused) { this.heard.length = 0; return; } this.step(dt);
  }
  private begin() { const night = this.g.dayMix.n > GULL.dusk; for (const [a, b] of this.phone ? GULL.phone : GULL.flocks) { const n = a + Math.floor(this.rnd() * (b - a + 1)), f: Flock = { x: 0, y: 0, a: 0, z: 0, to: [0, 0], ring: 0, turn: 1, loose: 1, away: night, gone: night, birds: [] }; this.flocks.push(f); for (let i = 0; i < n; i++) f.birds.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ang: 0, bank: 0, pitch: 0, beat: this.rnd() * 6.3, amp: 0, gh: 0, panic: 0, wait: 0, fx: 0, fy: 0, ox: 0, oy: 0, oz: 0, k: this.rnd(), flap: false, flapT: this.rnd() * 3 }); const c = this.coast!, at = c[Math.floor(this.rnd() * c.length)]; this.place(f, at[0], at[1], this.rnd() * 6.3); } }
  /** The whole flock in the air at x, y. */
  private place(f: Flock, x: number, y: number, a: number) {
    f.x = x; f.y = y; f.a = a; f.z = GULL.low + this.rnd() * (GULL.high - GULL.low); f.ring = 0; f.loose = 1; f.to = this.next(f); const R = 1.7 * Math.sqrt(f.birds.length) + 1.5;
    for (const b of f.birds) { const q = this.rnd() * 6.3, r = Math.sqrt(this.rnd()) * R; b.ox = Math.cos(q) * r * 1.3; b.oy = Math.sin(q) * r; b.oz = (this.rnd() - 0.5) * 4.5; b.x = x + b.ox; b.y = y + b.oy; b.gh = this.ground(b.x, b.y); b.z = Math.max(f.z + b.oz, b.gh + GULL.over); b.vx = Math.cos(a) * GULL.speed; b.vy = Math.sin(a) * GULL.speed; b.vz = 0; b.ang = a; b.bank = b.pitch = b.panic = b.wait = 0; }
  }
  private ground(x: number, y: number) { const m = this.g.map, S = this.S; return Math.max(m.terrain!.water, groundH(m, Math.max(0, Math.min(m.width, x / S)), Math.max(0, Math.min(m.height, y / S)))); }
  /** The next place to fly to: further along the coast, not where it just blew up, not where another flock is. */
  private next(f: Flock): [number, number] {
    const c = this.coast!; let best = c[0], top = -1e9; for (let i = 0; i < 18; i++) { const p = c[Math.floor(this.rnd() * c.length)], dx = p[0] - f.x, dy = p[1] - f.y, d = Math.hypot(dx, dy), i0 = this.flocks.indexOf(f);
      let s = -Math.abs(d - 75) / 45 + Math.cos(Math.atan2(dy, dx) - f.a) * 1.1 + this.rnd() * 0.8; for (const q of this.sore) if (Math.hypot(p[0] - q.x, p[1] - q.y) < q.r + 20) s -= 3; for (const o of this.flocks) if (o !== f && !o.gone && Math.hypot(p[0] - o.x, p[1] - o.y) < 45) s -= 1;
      if (this.eye && i0 <= 1) { const e = Math.hypot(p[0] - this.eye[0], p[1] - this.eye[1]); s -= Math.abs(e - 35) / (i0 ? 120 : 60); } if (s > top) { top = s; best = p; } } return best;
  }
  /** Out over the sea: the nearest edge of the map that lies in the water. */
  private sea(f: Flock): [number, number] { const W = this.W, H = this.H, S = this.S; let best: [number, number] = [f.x < W / 2 ? -60 : W + 60, f.y], bd = 1e9; for (let i = 1; i < 8; i++) for (const [x, y, ox, oy] of [[W * i / 8, 6, 0, -70], [W * i / 8, H - 6, 0, 70], [6, H * i / 8, -70, 0], [W - 6, H * i / 8, 70, 0]]) { const d = Math.hypot(x - f.x, y - f.y); if (d < bd && this.g.isWaterAt(x / S, y / S)) { bd = d; best = [x + ox, y + oy]; } } return best; }
  private step(dt: number) {
    const n = this.g.dayMix.n, W = this.W, H = this.H; if (this.eye && (this.eyeT -= dt) < 0) this.eye = null; for (const s of this.sore) s.t -= dt; if (this.sore.length && this.sore[0].t <= 0) this.sore = this.sore.filter((s) => s.t > 0);
    for (const [x, y, R] of this.heard) this.scare(x, y, R); this.heard.length = 0;
    for (const f of this.flocks) {
      if (f.gone) { if (n < GULL.dawn) { f.away = f.gone = false; const c = this.coast!, p = c[Math.floor(this.rnd() * c.length)]; f.x = p[0]; f.y = p[1]; const [x, y] = this.sea(f); this.place(f, x, y, Math.atan2(p[1] - y, p[0] - x)); } else continue; }
      if (!f.away && n > GULL.dusk) { f.away = true; f.ring = 0; f.to = this.sea(f); }
      const d = Math.hypot(f.to[0] - f.x, f.to[1] - f.y); let turn: number; if (f.ring > 0) { f.ring -= dt; turn = f.turn * 0.42; if (f.ring <= 0) f.to = this.next(f); } else { turn = lim(wrap(Math.atan2(f.to[1] - f.y, f.to[0] - f.x) - f.a) * 0.9, 0.5);
        if (d < 16 && !f.away) { f.z += (GULL.low + this.rnd() * (GULL.high - GULL.low) - f.z) * 0.8; if (this.rnd() < 0.4) { f.ring = 9 + this.rnd() * 10; f.turn = this.rnd() < 0.5 ? -1 : 1; } else f.to = this.next(f); } }
      f.a = wrap(f.a + turn * dt); const go = GULL.speed * (f.loose > 1.6 ? 0.8 : 1); f.x += Math.cos(f.a) * go * dt; f.y += Math.sin(f.a) * go * dt; f.loose += (1 - f.loose) * Math.min(1, dt * 0.16); let out = true;
      for (const b of f.birds) { this.fly(f, b, go, dt); if (b.x > -25 && b.y > -25 && b.x < W + 25 && b.y < H + 25) out = false; } if (f.away && out) f.gone = true;
    }
  }
  private scare(x: number, y: number, R: number) {
    let any = false; for (const f of this.flocks) { if (f.gone) continue; let hit = 0; for (const b of f.birds) { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy); if (d > R * (0.85 + 0.3 * b.k)) continue; hit++; const a = Math.atan2(dy, dx) + (this.rnd() - 0.5) * 1.7; b.fx = Math.cos(a); b.fy = Math.sin(a); if (b.panic <= 0) b.wait = d / 340 + this.rnd() * 0.22; b.panic = GULL.panic * (0.7 + 0.6 * this.rnd()) * (1.1 - 0.4 * (d / R)); }
      if (hit) { any = true; f.loose = Math.max(f.loose, 1 + 2.6 * (hit / f.birds.length)); f.ring = 0; f.a = Math.atan2(f.y - y, f.x - x); if (!f.away) { this.heed(x, y, R); f.to = this.next(f); } } } if (any) this.scares++;
  }
  private heed(x: number, y: number, r: number) { const s = this.sore.find((q) => Math.hypot(q.x - x, q.y - y) < 15); if (s) { s.t = GULL.sore; s.r = Math.max(s.r, r); } else { this.sore.push({ x, y, r, t: GULL.sore }); if (this.sore.length > 8) this.sore.shift(); } }
  private fly(f: Flock, b: Gull, go: number, dt: number) {
    const ca = Math.cos(f.a), sa = Math.sin(f.a), L = f.loose, tx = f.x + (b.ox * ca - b.oy * sa) * L, ty = f.y + (b.ox * sa + b.oy * ca) * L; b.wait = Math.max(0, b.wait - dt); const run = b.panic > 0 && !b.wait; if (run) b.panic -= dt;
    let wx = ca * go + lim((tx - b.x) * 0.45, 7), wy = sa * go + lim((ty - b.y) * 0.45, 7); if (run) { const k = Math.min(1, b.panic * 1.4); wx += (b.fx * GULL.flee - wx) * k; wy += (b.fy * GULL.flee - wy) * k; }
    for (const o of f.birds) if (o !== b) { const dx = b.x - o.x, dy = b.y - o.y, dz = (b.z - o.z) * 1.5, q = dx * dx + dy * dy + dz * dz; if (q < 6.5 && q > 1e-4) { const k = (6.5 - q) / 6.5 * 5 / Math.sqrt(q); wx += dx * k; wy += dy * k; } }
    const grab = run ? 26 : 9; let ax = (wx - b.vx) * 2, ay = (wy - b.vy) * 2; const am = Math.hypot(ax, ay); if (am > grab) { ax *= grab / am; ay *= grab / am; } b.vx += ax * dt; b.vy += ay * dt; let sp = Math.hypot(b.vx, b.vy) || 0.01; const top = b.panic > 0 ? GULL.flee : GULL.fast, q = sp > top ? top / sp : sp < GULL.slow ? GULL.slow / sp : 1; b.vx *= q; b.vy *= q; sp *= q; b.x += b.vx * dt; b.y += b.vy * dt;
    const a = Math.atan2(b.vy, b.vx), w = wrap(a - b.ang) / dt; b.ang = a; b.bank += (lim(Math.atan((w * sp) / 9.81), 1.05) - b.bank) * Math.min(1, dt * 7);
    const gh = this.ground(b.x, b.y), ahead = Math.max(this.ground(b.x + b.vx * 1.4, b.y + b.vy * 1.4), this.ground(b.x + b.vx * 2.9, b.y + b.vy * 2.9), this.ground(b.x + b.vx * 4.6, b.y + b.vy * 4.6)); b.gh += (gh - b.gh) * Math.min(1, dt * 2.2); const want = Math.max(f.z + b.oz * L + (run ? 9 : 0), Math.max(gh, ahead) + GULL.over + b.k * 3), vz = Math.max(-2.6, Math.min(ahead + 4 > b.z ? 10 : run ? 7 : 3.4, (want - b.z) * 0.8)); b.vz += (vz - b.vz) * Math.min(1, dt * 3); b.z += b.vz * dt; if (b.z < gh + 3) b.z = Math.min(gh + 3, b.z + 11 * dt); // (over the walls of El Morro in a hurry)
    b.pitch += (Math.atan2(b.vz, sp) * 0.9 - b.pitch) * Math.min(1, dt * 5); if ((b.flapT -= dt) < 0) { b.flap = !b.flap; b.flapT = b.flap ? 0.9 + this.rnd() * 2 : 1.6 + this.rnd() * 3.6; }
    const beat = run || b.vz > 0.6 || sp < 7 || b.flap ? 1 : 0; b.amp += (beat - b.amp) * Math.min(1, dt * (beat ? 9 : 4)); b.beat += dt * Math.PI * 2 * (run ? 4.6 : 2.7 + 0.5 * b.k) * (0.25 + 0.75 * b.amp);
  }
}
