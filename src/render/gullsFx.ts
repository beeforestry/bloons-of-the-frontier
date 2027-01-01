// The gulls on the map: first their shadows on the sea and the ground, later the birds over everything that stands or flies lower. A shadow lies
// where the map's sun throws it from the height its bird flies at, so the two part when a flock climbs.
import type { Game } from '../game/Game';
import type { Gull } from '../game/gulls';
import { SCALE } from '../core/scale';
import { LIFT, SUN } from './tidebreakerArt';
import { BEATS, CELL_M, clearGullArt, DIRS, gullSheet, type GullSheet } from './gullArt';

/** Map px from tip to tip (figures on the map are drawn far bigger than life), and px it is lifted for every metre it flies above the ground. */
const TIP = 38, PX_M = 5.5, /** the nearest metres to the middle of the flock count this much more: big as they are drawn, they would fly through each other */ ROOM = 1.15, NEAR = 7, TAU = Math.PI * 2;
export { clearGullArt };
export class GullsFx {
  /** 2 = a phone or a very slow game */ level = 0; /** how many birds were drawn */ drawn = 0;
  private s: GullSheet | null = null; private box = [0, 0, 0, 0]; private px = 1; /** with the whole map in view they grow a little, or they would be specks */ private far = 1;
  private each(g: Game, f: (b: Gull, x: number, y: number, h: number, size: number) => void) {
    const S = g.map.mpp ?? 0.05, [x0, y0, x1, y1] = this.box, W = g.map.width, H = g.map.height;
    for (const q of g.gulls.flocks) if (!q.gone) for (const b of q.birds) { const dx = b.x - q.x, dy = b.y - q.y, d = Math.hypot(dx, dy), k = d > 0.01 ? 1 + (ROOM * this.far * Math.min(d, NEAR)) / d : 1, x = (q.x + dx * k) / S, y = (q.y + dy * k) / S, h = Math.max(2, b.z - b.gh) * PX_M * this.far; if (x < x0 - 60 || x > x1 + 60 || y < y0 - 60 - h || y > y1 + 60 + h * LIFT || x < 4 || y < 4 || x > W - 4 || y > H - 4) continue; f(b, x, y, h, (TIP * SCALE.sprite * this.far * (0.92 + 0.16 * b.k) * (1 + h / 900) * CELL_M) / 1.4); }
  }
  private put(c: CanvasRenderingContext2D, im: HTMLCanvasElement, n: number, b: Gull, x: number, y: number, size: number) {
    const d = ((Math.round((b.ang / TAU) * DIRS) % DIRS) + DIRS) % DIRS, a = (d / DIRS) * TAU, p = b.amp < 0.4 ? BEATS : ((Math.floor((b.beat / TAU) * BEATS + 0.5) % BEATS) + BEATS) % BEATS, k = Math.max(0.5, Math.cos(b.bank)); // leaning over it looks narrower, across the way it heads
    c.save(); c.translate(x, y); c.rotate(b.ang); c.scale(1, k); c.rotate(-a); c.drawImage(im, d * n, p * n, n, n, -size / 2, -size / 2, size, size); c.restore();
  }
  /** `px` = screen px per map px, `zoom` the same in the page's own px. */
  ground(c: CanvasRenderingContext2D, g: Game, px: number, zoom: number, x0: number, y0: number, x1: number, y1: number, dark: number) {
    g.gulls.advance(); this.box = [x0, y0, x1, y1]; this.px = px; this.far = Math.min(1.6, Math.max(1, 19 / (TIP * SCALE.sprite * zoom))); this.s = g.gulls.flocks.length ? gullSheet(this.level >= 2) : null; const s = this.s; if (!s) return; const ga = c.globalAlpha;
    this.each(g, (b, x, y, h, size) => { c.globalAlpha = ga * (0.5 - Math.min(0.18, h / 900)) * (1 - 0.7 * dark); this.put(c, s.shade, s.shadePx, b, x + SUN.x * h, y + SUN.y * h, size * 0.96); }); c.globalAlpha = ga;
  }
  over(c: CanvasRenderingContext2D, g: Game) {
    this.drawn = 0; const s = this.s; if (!s) return; const sm = c.imageSmoothingEnabled; c.imageSmoothingEnabled = true;
    this.each(g, (b, x, y, h, size) => { const on = size * this.px, i = on > s.size * 0.75 ? 0 : on > s.size * 0.36 ? 1 : 2; this.put(c, s.mips[i], s.size >> i, b, x, y - h * LIFT, size); this.drawn++; }); c.imageSmoothingEnabled = sm;
  }
}
