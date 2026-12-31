// Treads, footprints and claw marks on the map, seen from above: the shapes of trackArt.ts lit by the map's sun, once for each of 16
// headings, then stamped where game/tracks.ts has them, under everything that stands. One small sheet, one drawImage a mark.
import type { Game } from '../game/Game';
import { CELLS, trackAtlas } from './trackArt';

/** Towards the sun (map px, y down) and its height, as for the craters. */
const LX = -0.28, LY = -0.72, LZ = 0.63, DIRS = 16, TAU = Math.PI * 2;
/** How much is drawn at once, in screenfuls of marks laid side by side (a trail right across the screen is about a tenth): normal, a slowed down game,
 *  a phone or a very slow one. The oldest are left out first, softly. There are always some. */
const MOST = [3, 1.2, 0.6];
/** Treads and furrows overlap by this share of their length, and fade out over it, so no seam shows. */
const JOIN = 0.26;

let sheet: HTMLCanvasElement | null = null, rows = 0; const W = 64;
/** The sheet, once it is whole: one heading a frame. */
function lit(): HTMLCanvasElement | null {
  if (rows === DIRS) return sheet; const at = trackAtlas(); if (!at) return null; const { data } = at, w = W, h = W * 2, z = at.w / W, cv = (sheet ??= document.createElement('canvas')); if (!rows) { cv.width = w * CELLS; cv.height = h * DIRS; } const q = cv.getContext('2d')!, im = q.createImageData(w * CELLS, h), D = im.data;
  const a = (rows / DIRS) * TAU + Math.PI / 2, c = Math.cos(a), s = Math.sin(a), lx = LX * c + LY * s, ly = LY * c - LX * s; // the sun as the picture sees it, whose front points up
  for (let j = 0; j < h; j++) for (let i = 0; i < w * CELLS; i++) { const c0 = (i / w) | 0, end = c0 < 2 || c0 === 6 ? Math.min(1, (j + 0.5) / (h * JOIN * 0.79), (h - j - 0.5) / (h * JOIN * 0.79)) : 1; let r = 0, g = 0, b = 0, al = 0;
    for (let v = 0; v < z; v++) for (let u = 0; u < z; u++) { const k = ((j * z + v) * at.w * CELLS + i * z + u) * 4, on = data[k + 3] / 255; if (!on) continue; const gx = (data[k] - 128) / 90, gy = (data[k + 1] - 128) / 90, deep = data[k + 2] / 255;
      const l = (gx * lx + gy * ly + LZ) / Math.hypot(gx, gy, 1) / LZ - 1, dark = Math.min(1, Math.max(0, -l) * 0.7 + deep * 0.36) * on, up = Math.min(0.55, Math.max(0, l) * 0.42) * on, m = up > dark, o = m ? up : dark; // turned earth is dark, the edge that catches the sun is light
      r += o * (m ? 255 : 44); g += o * (m ? 236 : 31); b += o * (m ? 196 : 17); al += o; }
    if (al > 0) { const k = (j * w * CELLS + i) * 4; D[k] = r / al; D[k + 1] = g / al; D[k + 2] = b / al; D[k + 3] = (255 * al * end) / (z * z); } }
  q.putImageData(im, 0, rows * h); return ++rows === DIRS ? cv : null;
}
/** After a GPU reset the sheet comes back blank. */
export function clearTrackArt() { sheet = null; rows = 0; }

export class TracksFx {
  /** 0 normal, 1 slowed down, 2 phone or very slow */ level = 0; /** how many were drawn */ drawn = 0;
  /** `px` = screen px per map px. */
  draw(c: CanvasRenderingContext2D, g: Game, px: number, x0: number, y0: number, x1: number, y1: number, k = 1) {
    const T = g.tracks, S = g.map.mpp ?? 0.05, most = MOST[this.level] * (x1 - x0) * (y1 - y0); this.drawn = 0; if (!T.n) return; const im = lit(); if (!im) return; const w = W, h = W * 2; let left = most; const ga = c.globalAlpha, sm = c.imageSmoothingEnabled; c.imageSmoothingEnabled = true;
    for (let i = T.n - 1, end = Math.max(0, T.n - T.cap); i >= end && left > 0; i--) { const j = i % T.cap; if (!T.big[j]) continue; const p = T.kind[j]!, x = T.x[j] + T.ox[j], y = T.y[j] + T.oy[j], R = p.px; if (x < x0 - R || x > x1 + R || y < y0 - R || y > y1 + R || R * px < 5) continue; const L = ((p.gap * p.every) / S) * (1 + JOIN), H = p.cell === 7 ? R : L;
      const f = T.fade(i); if (f < 0.02) continue; left -= R * H; const a = T.ang[j], n = ((Math.round((a / TAU) * DIRS) % DIRS) + DIRS) % DIRS;
      c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2); c.globalAlpha = ga * k * f * Math.max(0, Math.min(1, left / (most * 0.2))); c.drawImage(im, p.cell * w, n * h, w, h, -R / 2, -H / 2, R, H); c.restore(); this.drawn++; }
    c.globalAlpha = ga; c.imageSmoothingEnabled = sm;
  }
}
