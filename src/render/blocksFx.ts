// DESTRUCTION step 1, on the map: walls and structures lose the blocks that are gone (src/game/blocks.ts). A damaged sprite is cut
// block by block, the rubble lies where it fell (drawn once per state and kept), and what just broke flies off as stones with a
// shadow, seen from above like the rest of the map art. Drawing only; which blocks stand comes from the host.
import { turn, type Blk, type BlockLook } from '../data/blocks';
import type { Fall, Struct } from '../game/blocks';
import type { Tower } from '../entities/Tower';
import type { Game } from '../game/Game';
import { LIFT, SUN, TIDE } from './tidebreakerArt';
import { SMALL, pick, topFrame, type TopArt } from './topArt';
import type { Img } from './sprites';

type Src = HTMLImageElement | HTMLCanvasElement;
type RGB = [number, number, number];
const TONE: Record<BlockLook, RGB[]> = {
  lime: [[226, 215, 192], [205, 190, 160], [176, 120, 88]], stone: [[205, 189, 156], [181, 165, 134], [222, 208, 180]], concrete: [[178, 173, 163], [152, 147, 138], [120, 115, 107]],
  wood: [[139, 104, 66], [112, 82, 52], [163, 128, 86]], sand: [[205, 180, 128], [186, 160, 108], [219, 198, 150]], metal: [[98, 106, 78], [78, 84, 62], [122, 74, 52]], tile: [[92, 128, 96], [74, 106, 80], [198, 188, 170]], canvas: [[132, 126, 84], [112, 107, 70], [150, 144, 102]],
};
/** How a picture was taken: a point y up lies this far to the side and up the screen, and the ground is squashed this much. `down` = seen nearly from above. */
interface View { side: number; squash: number; up: number; down: boolean; /** alpha that counts as painted */ solid: number }
const SLANT: View = { side: 0, squash: 0.5, up: 0.85, down: false, solid: 205 }, ABOVE: View = { side: 0, squash: TIDE.squash, up: LIFT, down: true, solid: 205 }, SHADE: View = { side: SUN.x, squash: TIDE.squash, up: -SUN.y, down: true, solid: 90 };
const css = (c: RGB, k: number, a = 1) => `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`;
const hash = (n: number) => { let t = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); t = Math.imul(t ^ (t >>> 12), 0x297a2d39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; };
/** A series of numbers 0..1 that is the same on every screen for the same block. */
const dice = (seed: number) => { let i = seed * 7919 + 17; return () => hash((i += 0x9e3779b9 | 0)); };

/** The map's photo was taken at a slant: its roofs and wall tops lie this far (px, per corner of `rect`) from the outlines on the ground. */
const LEAN: Record<number, [number, number][]> = {
  270181111: [[-31, -14], [-17, -7], [-23, 7], [-45, 0]], 529578924: [[5, 2], [8, -28], [11, -9], [10, 8]], 530388980: [[-18, -1], [-16, -2], [-2, -2], [3, -4]], 530388981: [[-1, 0], [-23, 4], [-19, 12], [-5, 11]],
  530388982: [[-1, -1], [-20, 3], [-18, 7], [0, 3]], 530388983: [[9, -3], [8, 0], [7, 1], [11, -1]], 530388985: [[-4, 5], [11, 4], [12, -8], [-3, -8]],
};

interface Stone { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; a: number; w: number; t: number; life: number; tone: RGB; long: number }
interface Puff { x: number; y: number; vx: number; vy: number; r: number; t: number; life: number; tone: RGB }

/** One stone seen from above: a lumpy outline with a lit top and a dark side. */
function stone(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, tone: RGB, long: number, k = 1, alpha = 1) {
  const co = Math.cos(a), si = Math.sin(a), n = long > 1.6 ? 4 : 6, path = (dx: number, dy: number, s: number) => { c.beginPath(); for (let i = 0; i < n; i++) { const q = (i / n) * 6.2832 + (n === 4 ? 0.6 : 0), m = 0.82 + 0.3 * hash(i * 31 + ((r * 97) | 0)), u = Math.cos(q) * r * long * m * s, v = Math.sin(q) * r * m * s; c.lineTo(x + u * co - v * si + dx, y + u * si + v * co + dy); } c.closePath(); };
  path(0, r * 0.3, 1); c.fillStyle = css(tone, 0.5 * k, alpha); c.fill(); path(0, 0, 1); c.fillStyle = css(tone, 0.86 * k, alpha); c.fill(); path(-r * 0.12, r * 0.02 - r * 0.16, 0.66); c.fillStyle = css(tone, 1.02 * k, alpha); c.fill();
}

export class BlocksFx {
  /** fewer stones on phones / low quality */ light = false;
  private stones: Stone[] = []; private puffs: Puff[] = []; private g: Game | null = null;
  private ground = new Map<Struct, { ver: number; cv: HTMLCanvasElement; x: number; y: number; k: number }>();
  private worn = new Map<Struct, { ver: number; src: Src; cv: HTMLCanvasElement }>(); private wornTop = new Map<Struct, { ver: number; src: Img; i: number; art: TopArt }>(); private opaque = new WeakMap<object, [number, number, number, number]>();
  stats = { falls: 0, stones: 0, redraws: 0 };
  private listen = (f: Fall) => this.burst(f);
  attach(g: Game) { if (this.g === g) return; this.detach(); this.g = g; g.blocks.on.add(this.listen); }
  detach() { this.g?.blocks.on.delete(this.listen); this.g = null; this.stones = []; this.puffs = []; this.ground.clear(); this.worn.clear(); this.wornTop.clear(); }
  private get S() { return this.g!.map.mpp ?? 0.05; }
  /** Metres → map px as this structure is drawn. */
  private px(s: Struct) { return s.spread / this.S; }

  /** Where the map shows a block of s (px from its centre). */
  private spot(s: Struct, b: Blk): [number, number] {
    const k = this.px(s), [tx, tz] = turn(b.x, b.z, s.a), x = tx * k, y = tz * k, o = s.group === 'osm' ? this.g!.map.blocks![s.ref] : null, L = o && LEAN[o.id]; if (!o || !L) return [x, y];
    const [a, c, , d] = o.rect, X = s.x + x - a[0], Y = s.y + y - a[1], ux = c[0] - a[0], uy = c[1] - a[1], vx = d[0] - a[0], vy = d[1] - a[1], u = Math.max(0, Math.min(1, (X * ux + Y * uy) / (ux * ux + uy * uy))), v = Math.max(0, Math.min(1, (X * vx + Y * vy) / (vx * vx + vy * vy)));
    const m = (i: 0 | 1) => (L[0][i] * (1 - u) + L[1][i] * u) * (1 - v) + (L[3][i] * (1 - u) + L[2][i] * u) * v; return [x + m(0), y + m(1)];
  }
  /** The watchtower is a stone one on the map (a wooden one in first person), the barrier a wooden fence. */
  private tone(s: Struct, b: Blk) { return TONE[s.kind === 'watchtower' ? 'stone' : s.kind === 'barrier' ? 'wood' : b.look]; }
  /** What just came down flies off, away from the blast. */
  private burst(f: Fall) {
    if (!f.lost.length || f.s.group === 'field') return; const { s } = f, k = this.px(s), cap = this.light ? 26 : 90, r = dice(s.i * 131 + f.lost[0]); this.stats.falls++;
    const step = Math.max(1, f.lost.length / (this.light ? 8 : 26));
    for (let q = 0; q < f.lost.length && this.stones.length < cap; q += step) {
      const b = s.layout.blocks[f.lost[q | 0]], [ox, oy] = this.spot(s, b), x = s.x + ox, y = s.y + oy, away = Math.atan2(y - f.y, x - f.x) + (r() - 0.5) * 1.6, near = Math.max(0.25, 1 - Math.hypot(x - f.x, y - f.y) / (f.r * 1.3 + 30)), v = (14 + 46 * r()) * near * 1.4, T = this.tone(s, b);
      for (let n = this.light ? 1 : 2; n--; ) this.stones.push({ x, y, z: Math.max(3, b.y * k * 0.7), vx: Math.cos(away) * v * (0.6 + r()), vy: Math.sin(away) * v * (0.6 + r()), vz: 26 + 62 * r() * near, r: Math.min(5.5, Math.max(1.6, Math.min(b.hx, b.hy) * k * (0.45 + 0.4 * r()))), a: r() * 6.28, w: (r() - 0.5) * 14, t: 0, life: 1.6 + r(), tone: T[(r() * T.length) | 0], long: T === TONE.wood ? 1.9 : 1 + 0.5 * r() });
      if (this.puffs.length < (this.light ? 14 : 44)) this.puffs.push({ x, y, vx: Math.cos(away) * v * 0.35, vy: Math.sin(away) * v * 0.35 - 3, r: (0.9 + r()) * Math.min(26, 1.1 * k), t: 0, life: 1 + 0.9 * r(), tone: b.look === 'metal' || b.look === 'wood' ? [150, 136, 112] : [214, 202, 178] });
    }
    this.stats.stones = Math.max(this.stats.stones, this.stones.length);
  }

  /** Under everybody's feet: scars where walls stood, and the rubble. */
  drawGround(c: CanvasRenderingContext2D, g: Game, inView: (x: number, y: number, m?: number) => boolean) {
    this.attach(g); if (!g.blocks.ver) return;
    for (const s of g.blocks.list) {
      if (s.group === 'field' || s.n === s.layout.blocks.length) continue; const R = Math.max(s.layout.rx, s.layout.rz) * this.px(s) + 40; if (!inView(s.x, s.y, R)) continue;
      let q = this.ground.get(s); if (!q || q.ver !== s.ver) { q = { ver: s.ver, ...this.rubble(s) }; this.ground.set(s, q); this.stats.redraws++; }
      c.drawImage(q.cv, q.x, q.y, q.cv.width / q.k, q.cv.height / q.k);
    }
  }
  private rubble(s: Struct) {
    const k = this.px(s), pad = 60, w = s.layout.rx * k + pad, h = s.layout.rz * k + pad, R = Math.max(w, h), sc = Math.min(2, 1000 / (R * 2)), cv = document.createElement('canvas'); cv.width = cv.height = Math.ceil(R * 2 * sc);
    const c = cv.getContext('2d')!, at = (b: Blk) => this.spot(s, b); c.setTransform(sc, 0, 0, sc, R * sc, R * sc);
    const lost = s.layout.blocks.map((b, i) => ({ b, i })).filter((q) => !s.up[q.i]);
    if (s.group === 'osm') { // the photo still shows the wall / the roof: dust and bare ground over what is gone
      const roof = s.kind === 'pavilion', done = new Set<string>();
      for (const { b, i } of lost) { if (roof ? b.look !== 'tile' : s.layout.blocks.some((q, j) => s.up[j] && Math.hypot(q.x - b.x, q.z - b.z) < 0.1)) continue; const key = `${b.x.toFixed(1)},${b.z.toFixed(1)}`; if (done.has(key)) continue; done.add(key);
        const [x, y] = at(b), r = dice(i + 5); c.save(); c.translate(x, y); c.rotate(-(b.a + s.a)); const ex = (roof ? 0.16 : 0.35) * k, u = b.hx * k + ex, v = b.hz * k + ex; if (roof) { c.fillStyle = css([176, 168, 150], 0.95 + 0.07 * r()); c.fillRect(-u, -v, u * 2, v * 2); c.restore(); continue; }
        c.fillStyle = css([206, 190, 158], 0.9 + 0.14 * r(), 0.92); c.beginPath(); for (let q = 0; q < 10; q++) { const t = (q / 10) * 6.2832, m = 0.9 + 0.22 * r(), cx = Math.max(-1, Math.min(1, Math.cos(t) * 1.35)), cy = Math.max(-1, Math.min(1, Math.sin(t) * 1.35)); c.lineTo(cx * u * m, cy * v * m); } c.closePath(); c.fill(); c.restore(); }
      if (roof) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(24,26,20,0.34)'; for (const [i, b] of s.layout.blocks.entries()) if (s.up[i] && b.look === 'tile') { const [x, y] = at(b); c.save(); c.translate(x + 3, y + 9); c.rotate(-(b.a + s.a)); c.fillRect(-b.hx * k - 3, -b.hz * k - 3, b.hx * k * 2 + 6, b.hz * k * 2 + 6); c.restore(); } c.globalCompositeOperation = 'source-over'; } // what is left of the roof throws its shadow on the floor
    } else { c.fillStyle = 'rgba(96,82,58,0.16)'; for (const { b, i } of lost) { const [x, y] = at(b), r = dice(i + 9); c.beginPath(); c.ellipse(x, y, (b.hx + 0.5) * k * (0.7 + 0.4 * r()), (b.hx + 0.4) * k * 0.6, 0, 0, 6.2832); c.fill(); } }
    // stones: shadows first, then the stones from the far side to the near one
    const L: { x: number; y: number; r: number; a: number; tone: RGB; long: number }[] = [], most = this.light ? 90 : 320, full = Math.min(1, most / Math.max(1, lost.length * 3));
    for (const { b, i } of lost) { const r = dice(s.i * 977 + i), [x, y] = at(b), T = this.tone(s, b); for (let n = 0, N = b.look === 'tile' ? 7 : 3; n < N; n++) { if (r() > full) continue; const a = r() * 6.28, d = (0.15 + (b.look === 'tile' ? b.hx : 0.95) * (b.look === 'tile' ? r() : r() * r()) + b.y * 0.12) * k, z = Math.min(10, Math.min(b.hx, b.hz, 0.42) * k) * (n ? 0.32 + 0.3 * r() : 0.55 + 0.25 * r()); L.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.85, r: Math.max(1.3, z), a: r() * 3.14, tone: T[(r() * T.length) | 0], long: T === TONE.wood ? 1.7 + 0.6 * r() : 1 + 0.45 * r() }); } }
    L.sort((p, q) => p.y - q.y); c.fillStyle = 'rgba(26,20,10,0.34)'; for (const q of L) { c.beginPath(); c.ellipse(q.x + q.r * SUN.x, q.y + q.r * SUN.y * 0.7, q.r * q.long * 1.05, q.r * 0.85, q.a * 0.3, 0, 6.2832); c.fill(); }
    for (const q of L) stone(c, q.x, q.y, q.r, q.a, q.tone, q.long);
    return { cv, x: s.x - R, y: s.y - R, k: sc };
  }

  /** The sprite of a prop / structure with the missing blocks cut out (the sprite itself while it is whole). `flip` = drawn mirrored. */
  sprite(g: Game, group: 'env' | 'prop', ref: number, im: Src, flip = false): Src | null {
    const s = g.blocks.ver ? g.blocks.of(group, ref) : undefined; return s ? this.cut(s, im, flip) : im;
  }
  /** The structure behind a map prop / garrison building, once anything broke. */
  struct(g: Game, group: 'env' | 'prop', ref: number): Struct | undefined { return g.blocks.ver ? g.blocks.of(group, ref) : undefined; }
  /** The Stone Wall a player built. */
  wallOf(g: Game, t: Tower): Struct { this.attach(g); return g.blocks.wall(t); }
  /** Its sheet seen from above (topArt.ts) without the blocks that are gone, and the shadow of what is left: the sheet itself while it is whole, null when nothing stands.
   *  A cut sheet has one picture (heading 0) at twice the numbers, so `s.u` says its scale. `size` = screen px per picture px. */
  above(s: Struct, t: TopArt, heading: number, size: number): TopArt | null {
    if (s.n === s.layout.blocks.length) return t; if (!s.n) return null;
    const [im, z] = pick(t, size), i = topFrame(t.s, 0, heading).i, old = this.wornTop.get(s); if (old && old.ver === s.ver && old.i === i && (old.src === im || z === SMALL)) return old.art;
    const r = t.s.r, o = i * 6, q = (t.s.c * t.s.n + i) * 6, cut = (src: Img, k: number, at: number, v: View) => { const w = r[at + 2], h = r[at + 3], cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d')!.drawImage(src, r[at] * k, r[at + 1] * k, w * k, h * k, 0, 0, w, h); return this.carve(s, cv, v); };
    const a = cut(im, z, o, ABOVE), b = cut(t.im, SMALL, q, SHADE), cv = document.createElement('canvas'); cv.width = Math.max(a.width, b.width); cv.height = a.height + 2 + b.height; const c = cv.getContext('2d')!; c.drawImage(a, 0, 0); c.drawImage(b, 0, a.height + 2);
    const art: TopArt = { key: t.key + '#' + s.i, im: cv, s: { c: 1, n: 1, u: t.s.u * 2, r: [0, 0, a.width * 2, a.height * 2, r[o + 4] * 2, r[o + 5] * 2, 0, (a.height + 2) * 2, b.width * 2, b.height * 2, r[q + 4] * 2, r[q + 5] * 2] }, used: 0, near: 0 };
    this.wornTop.set(s, { ver: s.ver, src: im, i, art }); this.stats.redraws++; return art;
  }
  /** The painting of the Stone Wall, where the sheet from above can't be had. */
  wall(g: Game, t: Tower, im: Src): Src { this.attach(g); return this.cut(g.blocks.wall(t), im) ?? im; }
  private cut(s: Struct, im: Src, flip = false): Src | null {
    if (s.n === s.layout.blocks.length) return im; if (!s.n) return null;
    const old = this.worn.get(s); if (old && old.ver === s.ver && old.src === im) return old.cv;
    const cv = this.carve(s, im, SLANT, flip, old?.cv); this.worn.set(s, { ver: s.ver, src: im, cv }); this.stats.redraws++; return cv;
  }
  private carve(s: Struct, im: Src, V: View, flip = false, cv = document.createElement('canvas')): HTMLCanvasElement {
    const W = im.width, H = im.height; cv.width = W; cv.height = H; const c = cv.getContext('2d')!, o = this.solid(im, V.solid); c.drawImage(im, 0, 0);
    // every block as it looks from the map's viewpoint, fitted into the drawn part of the sprite
    const hull = s.layout.blocks.map((b) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const u of [-1, 1]) for (const w of [-1, 1]) for (const e of [-1, 1]) { const [bx, bz] = turn(u * b.hx, w * b.hz, b.a), [x, z] = turn(b.x + bx, b.z + bz, s.a), h = b.y + e * b.hy, X0 = x + h * V.side, Y0 = z * V.squash - h * V.up; x0 = Math.min(x0, X0); x1 = Math.max(x1, X0); y0 = Math.min(y0, Y0); y1 = Math.max(y1, Y0); } return [x0, x1, y0, y1]; });
    const lo = [Math.min(...hull.map((q) => q[0])), Math.min(...hull.map((q) => q[2]))], hi = [Math.max(...hull.map((q) => q[1])), Math.max(...hull.map((q) => q[3]))];
    const X = (x: number) => { const t = (x - lo[0]) / (hi[0] - lo[0]); return o[0] + (flip ? 1 - t : t) * (o[2] - o[0]); }, Y = (y: number) => o[1] + ((y - lo[1]) / (hi[1] - lo[1])) * (o[3] - o[1]);
    const m = document.createElement('canvas'); m.width = W; m.height = H; const pen = m.getContext('2d')!, q = pen;
    const rough = (h: number[], i: number, grow: number, q = pen) => { const a = X(h[0]), b = X(h[1]), t = Y(h[2]), d = Y(h[3]), r = dice(i * 13 + 3), cx = (a + b) / 2, cy = (t + d) / 2, u = Math.abs(b - a) / 2 + grow, v = (d - t) / 2 + grow; q.beginPath(); for (let n = 0; n < 12; n++) { const g2 = (n / 12) * 6.2832, k = 0.86 + 0.24 * r(); q.lineTo(cx + Math.max(-1, Math.min(1, Math.cos(g2) * 1.4)) * u * k, cy + Math.max(-1, Math.min(1, Math.sin(g2) * 1.4)) * v * k); } q.closePath(); q.fill(); };
    q.fillStyle = '#000'; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'destination-out'; const g1 = W * 0.022;
    const back = hull.map((_, i) => i).sort((i, j) => { const f = (n: number) => { const b = s.layout.blocks[n]; return V.down ? b.y : turn(b.x, b.z, s.a)[1] * 2 + b.y * 0.2; }; return f(i) - f(j); }); // from the far side to the near one: a gap in front shows none of what stood there (from above: from the ground up)
    // from above: first the ground where nothing is left, then what stands, then the tops missing off a stump
    const B = s.layout.blocks, stump = (i: number) => B.some((b, j) => s.up[j] && b.y < B[i].y - 0.05 && Math.hypot(b.x - B[i].x, b.z - B[i].z) < Math.max(b.hx, b.hz) * 0.9), rank = V.down ? B.map((_, i) => (s.up[i] ? 1 : stump(i) ? 2 : 0)) : null;
    if (rank) back.sort((i, j) => rank[i] - rank[j] || B[i].y - B[j].y);
    for (const i of back) { q.globalCompositeOperation = s.up[i] ? 'source-over' : 'destination-out'; rough(hull[i], i, s.up[i] ? g1 * 0.6 : g1 * (rank?.[i] === 0 ? 2.6 : 1.3)); } q.globalCompositeOperation = 'source-over';
    if (s.n < s.layout.blocks.length * 0.5) { q.globalCompositeOperation = 'destination-in'; const keep = document.createElement('canvas'); keep.width = W; keep.height = H; const kq = keep.getContext('2d')!; kq.fillStyle = '#000'; hull.forEach((h, i) => { if (s.up[i]) { const a = X(h[0]), b = X(h[1]); kq.fillRect(Math.min(a, b) - g1 * 3, Y(h[2]) - g1 * 2, Math.abs(b - a) + g1 * 6, Y(h[3]) - Y(h[2]) + g1 * 4); } }); q.drawImage(keep, 0, 0); } // little left: no scraps of it hanging in the air
    c.globalCompositeOperation = 'destination-in'; c.drawImage(m, 0, 0); if (V === SHADE) { c.globalCompositeOperation = 'source-over'; return cv; }
    // broken edges: the inside of the wall shows darker along the cut
    c.globalCompositeOperation = 'source-atop'; c.shadowColor = 'rgba(30,22,12,0.75)'; c.shadowBlur = W * 0.03; const inv = document.createElement('canvas'); inv.width = W; inv.height = H; const iq = inv.getContext('2d')!; iq.fillStyle = '#1e160c'; iq.fillRect(0, 0, W, H); iq.globalCompositeOperation = 'destination-out'; iq.drawImage(m, 0, 0); c.drawImage(inv, 0, 0); c.shadowColor = 'transparent'; c.shadowBlur = 0; c.globalCompositeOperation = 'source-over';
    // through a gap in front one sees the inside of what still stands behind it, in the shade (from above: the stump of a wall that lost its top)
    const deep = document.createElement('canvas'); deep.width = W; deep.height = H; const dq = deep.getContext('2d')!; dq.drawImage(im, 0, 0); dq.globalCompositeOperation = 'source-atop'; dq.fillStyle = V.down ? 'rgba(22,17,10,0.42)' : 'rgba(22,17,10,0.58)'; dq.fillRect(0, 0, W, H);
    const hold = document.createElement('canvas'); hold.width = W; hold.height = H; const hq = hold.getContext('2d')!; hq.fillStyle = '#000'; for (const i of back) if (s.up[i]) rough(hull[i], i, g1 * 0.4, hq); dq.globalCompositeOperation = 'destination-in'; dq.drawImage(hold, 0, 0);
    c.globalCompositeOperation = 'destination-over'; c.drawImage(deep, 0, 0); c.globalCompositeOperation = 'source-over'; return cv;
  }
  /** The part of a sprite that is really painted (its soft baked shadow left out). */
  private solid(im: Src, lo: number): [number, number, number, number] {
    let o = this.opaque.get(im); if (o) return o; const W = im.width, H = im.height; o = [0, 0, W, H];
    try { const n = 96, t = document.createElement('canvas'); t.width = t.height = n; const c = t.getContext('2d', { willReadFrequently: true })!; c.drawImage(im, 0, 0, n, n); const d = c.getImageData(0, 0, n, n).data; let x0 = n, y0 = n, x1 = 0, y1 = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (d[(y * n + x) * 4 + 3] > lo) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); } if (x1 > x0) o = [(x0 / n) * W, (y0 / n) * H, (x1 / n) * W, (y1 / n) * H]; } catch { /* unreadable: the whole picture */ }
    this.opaque.set(im, o); return o;
  }

  update(dt: number) {
    for (const s of this.stones) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vz -= 190 * dt; s.a += s.w * dt; if (s.z < 0) { s.z = 0; if (Math.abs(s.vz) < 22) { s.vz = s.vx = s.vy = s.w = 0; } else { s.vz *= -0.34; s.vx *= 0.5; s.vy *= 0.5; s.w *= 0.5; } } }
    for (const p of this.puffs) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.6 * dt; }
    if (this.stones.length) this.stones = this.stones.filter((s) => s.t < s.life); if (this.puffs.length) this.puffs = this.puffs.filter((p) => p.t < p.life);
  }
  /** Over the units: what is still flying, and the dust. */
  drawAir(c: CanvasRenderingContext2D) {
    if (!this.stones.length && !this.puffs.length) return; c.save();
    for (const s of this.stones) { const f = Math.min(1, (s.life - s.t) / 0.4); c.fillStyle = `rgba(26,20,10,${0.3 * f})`; c.beginPath(); c.ellipse(s.x + s.z * SUN.x, s.y + s.z * SUN.y + 2, s.r * s.long, s.r * 0.75, 0, 0, 6.2832); c.fill(); }
    for (const p of this.puffs) { const t = p.t / p.life, R = p.r * (0.7 + 1.5 * t), a = 0.42 * (1 - t) * Math.min(1, p.t * 9), g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, R); g.addColorStop(0, css(p.tone, 1, a)); g.addColorStop(0.6, css(p.tone, 0.96, a * 0.6)); g.addColorStop(1, css(p.tone, 0.9, 0)); c.fillStyle = g; c.fillRect(p.x - R, p.y - R, R * 2, R * 2); }
    for (const s of this.stones) { const f = Math.min(1, (s.life - s.t) / 0.4); stone(c, s.x, s.y - s.z * LIFT, s.r * (1 + s.z / 160), s.a, s.tone, s.long, 1, f); }
    c.restore();
  }
}
