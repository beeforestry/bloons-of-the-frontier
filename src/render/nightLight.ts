// t215 NIGHT ON THE TACTICAL MAP: a small light map (moonlight plus warm pools around the base, the towers and the troops, and El Morro's
// beam sweeping round) is multiplied over the painted ground, and softly over what stands on it, so bugs and towers stay easy to read.
import type { Game } from '../game/Game';
import { LIGHTHOUSE } from '../data/daytime';

const K = 6; // one light-map pixel covers this many screen pixels (it is only soft gradients)
const MOON = '#6274ae', WARM: [number, number, number] = [255, 196, 120], COOL: [number, number, number] = [150, 190, 255];
const pool = (rgb: [number, number, number]) => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d')!, g = c.createRadialGradient(64, 64, 0, 64, 64, 64), s = rgb.join(',');
  g.addColorStop(0, `rgba(${s},0.95)`); g.addColorStop(0.35, `rgba(${s},0.55)`); g.addColorStop(0.7, `rgba(${s},0.16)`); g.addColorStop(1, `rgba(${s},0)`); c.fillStyle = g; c.fillRect(0, 0, 128, 128); return cv;
};

export class NightLight {
  private cv = document.createElement('canvas'); private c = this.cv.getContext('2d')!; private warm = pool(WARM); private cool = pool(COOL); private t = 0;
  /** Redraw the light map for the view rectangle (map px). */
  update(g: Game, x0: number, y0: number, x1: number, y1: number, screenW: number, dt: number) {
    const w = Math.max(32, Math.round(screenW / K)), h = Math.max(18, Math.round((w * (y1 - y0)) / Math.max(1, x1 - x0))), c = this.c, k = w / Math.max(1, x1 - x0);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.t += dt; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.fillStyle = MOON; c.fillRect(0, 0, w, h);
    c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); c.globalCompositeOperation = 'lighter';
    const lamp = (im: HTMLCanvasElement, x: number, y: number, r: number, a: number) => { if (x + r < x0 || x - r > x1 || y + r < y0 || y - r > y1) return; c.globalAlpha = a; c.drawImage(im, x - r, y - r, r * 2, r * 2); };
    for (const b of g.buildings) lamp(this.warm, b.x, b.y + 16, b.isHQ ? 290 : 160, (b.isHQ ? 1 : 0.85) * (0.97 + 0.03 * Math.sin(this.t * 3 + b.x)));
    for (const t of g.towers) lamp(this.warm, t.x, t.y + 6, 84, 0.55);
    let n = 0; for (const u of g.units) { if (!u.alive || u.garrison) continue; if (++n > 60) break; lamp(this.cool, u.x, u.y, 60, 0.28); }
    for (const u of g.units) { // t216: the players' flashlights
      const a = u.manual?.aim ?? (u.possessedBy >= 0 ? u.netAim : null); if (!u.alive || u.garrison || a == null || (u.manual ? u.manual.lamp === false : u.lampOff)) continue; const R = 24 / (g.map.mpp ?? 0.05) * 1.1; if (u.x + R < x0 || u.x - R > x1 || u.y + R < y0 || u.y - R > y1) continue;
      const gr = c.createRadialGradient(u.x, u.y, 0, u.x, u.y, R); gr.addColorStop(0, 'rgba(225,235,255,0.75)'); gr.addColorStop(0.45, 'rgba(225,235,255,0.3)'); gr.addColorStop(1, 'rgba(225,235,255,0)');
      c.globalAlpha = 1; c.fillStyle = gr; for (const w of [0.36, 0.2]) { c.beginPath(); c.moveTo(u.x, u.y); c.arc(u.x, u.y, R, a - w, a + w); c.fill(); }
    }
    for (const p of g.projectiles) { if (p.o.kind === 'bee') continue; if (++n > 140) break; lamp(this.warm, p.x, p.y, 34, 0.35); }
    if (g.map.id === 'morro') this.beam(g.reduceFlash ? 0 : this.t * 0.55);
    c.globalAlpha = 1;
  }
  private beam(a: number) {
    const c = this.c, [x, y] = LIGHTHOUSE, L = 1500, W = 0.075;
    for (const s of [0, Math.PI]) {
      const dx = Math.cos(a + s), dy = Math.sin(a + s), gr = c.createLinearGradient(x, y, x + dx * L, y + dy * L);
      gr.addColorStop(0, 'rgba(255,240,205,0.5)'); gr.addColorStop(0.5, 'rgba(255,240,205,0.22)'); gr.addColorStop(1, 'rgba(255,240,205,0)');
      c.globalAlpha = 1; c.fillStyle = gr;
      for (const k of [1, 0.55]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a + s - W * k) * L, y + Math.sin(a + s - W * k) * L); c.lineTo(x + Math.cos(a + s + W * k) * L, y + Math.sin(a + s + W * k) * L); c.fill(); }
    }
  }
  /** Multiply it over what has been drawn so far; k = how strongly (1 = the full night). */
  lay(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, k: number) {
    c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = k; c.imageSmoothingEnabled = true; c.drawImage(this.cv, x0, y0, x1 - x0, y1 - y0); c.restore();
  }
}
