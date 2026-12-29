// =============================================================================
// Pooled particle system (struct-of-arrays, zero allocation per frame).
// Kinds: glow sparks / trails (additive, cached radial sprites), dust puffs,
// pollen & leaves (ambient near flora). Hard cap scales with quality level.
// =============================================================================
import { FLY, LIFT, SUN } from './tidebreakerArt';
import { IMG } from './sprites';
export const enum PK { Glow = 0, Dust = 1, Pollen = 2, Leaf = 3, Ember = 4, /** billowing smoke (fx_puffs), tinted by its colour */ Smoke = 5 }
const CAP = 2400;
export const QUALITY_CAPS = [2000, 900, 350];

export class Particles {
  readonly x = new Float32Array(CAP); readonly y = new Float32Array(CAP);
  readonly vx = new Float32Array(CAP); readonly vy = new Float32Array(CAP);
  readonly life = new Float32Array(CAP); readonly max = new Float32Array(CAP);
  readonly size = new Float32Array(CAP); readonly kind = new Uint8Array(CAP);
  readonly color = new Uint32Array(CAP); readonly rot = new Float32Array(CAP);
  /** Smoke: px over the ground, so that it casts a shadow (0 = none). */ readonly high = new Float32Array(CAP);
  n = 0;
  /** Current cap (lowered by the FPS governor). */
  cap = QUALITY_CAPS[0];
  private glowCache = new Map<number, HTMLCanvasElement>();
  spawn(k: PK, x: number, y: number, vx: number, vy: number, life: number, size: number, rgb: number, high = 0) {
    if (this.n >= this.cap) {
      if (k === PK.Pollen || k === PK.Leaf) return; // ambient first to go
      // overwrite the oldest-ish slot (cheap ring behaviour)
      const i = (Math.random() * this.n) | 0; this.set(i, k, x, y, vx, vy, life, size, rgb, high); return;
    }
    this.set(this.n++, k, x, y, vx, vy, life, size, rgb, high);
  }
  private set(i: number, k: PK, x: number, y: number, vx: number, vy: number, life: number, size: number, rgb: number, high: number) {
    this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy; this.life[i] = life; this.max[i] = life;
    this.size[i] = size; this.kind[i] = k; this.color[i] = rgb; this.rot[i] = Math.random() * 6.28; this.high[i] = high;
  }
  update(dt: number) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.copy(--this.n, i); continue; }
      const k = this.kind[i];
      if (k === PK.Dust) { this.vx[i] *= 1 - 2.5 * dt; this.vy[i] *= 1 - 2.5 * dt; this.size[i] += dt * 10; }
      else if (k === PK.Smoke) { const u = this.life[i] / this.max[i]; this.vx[i] *= 1 - 2.2 * dt; this.vy[i] *= 1 - 2.2 * dt; this.vx[i] += 7 * dt; this.vy[i] -= 5 * dt; this.size[i] *= 1 + (0.35 + 1.1 * u) * dt; this.rot[i] += ((i & 1) * 2 - 1) * 0.35 * dt; } // spreads fast at first, then hangs and drifts off
      else if (k === PK.Pollen) { this.vx[i] += Math.sin(this.life[i] * 3 + i) * 12 * dt; }
      else if (k === PK.Leaf) { this.vx[i] += Math.sin(this.life[i] * 2 + i) * 30 * dt; this.rot[i] += dt * 3; }
      else if (k === PK.Ember) { this.vy[i] -= 30 * dt; }
      this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt;
      i++;
    }
  }
  private copy(from: number, to: number) {
    this.x[to] = this.x[from]; this.y[to] = this.y[from]; this.vx[to] = this.vx[from]; this.vy[to] = this.vy[from];
    this.life[to] = this.life[from]; this.max[to] = this.max[from]; this.size[to] = this.size[from];
    this.kind[to] = this.kind[from]; this.color[to] = this.color[from]; this.high[to] = this.high[from]; this.rot[to] = this.rot[from];
  }
  /** Cached soft radial glow sprite per colour (built once, drawn with drawImage). */
  glow(rgb: number): HTMLCanvasElement {
    let c = this.glowCache.get(rgb);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = 32;
      const x = c.getContext('2d')!, r = (rgb >> 16) & 255, g = (rgb >> 8) & 255, b = rgb & 255;
      const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, `rgba(255,255,255,1)`); gr.addColorStop(0.25, `rgba(${r},${g},${b},0.9)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
      this.glowCache.set(rgb, c);
    }
    return c;
  }
  private puffCache = new Map<number, HTMLCanvasElement[]>();
  /** The four puffs of smoke in one colour (made once); null until the picture has loaded. */
  puffs(rgb: number): HTMLCanvasElement[] | null {
    const im = IMG.fx_puffs; if (!im) return null; let a = this.puffCache.get(rgb);
    if (!a) {
      a = [0, 1, 2, 3].map((n) => {
        const c = document.createElement('canvas'), x = (c.width = c.height = 64, c.getContext('2d')!), put = () => x.drawImage(im, n * im.height, 0, im.height, im.height, 0, 0, 64, 64);
        put(); x.globalCompositeOperation = 'multiply'; x.fillStyle = `#${rgb.toString(16).padStart(6, '0')}`; x.fillRect(0, 0, 64, 64); x.globalCompositeOperation = 'destination-in'; put(); return c;
      });
      this.puffCache.set(rgb, a);
    }
    return a;
  }
  /** Draw with view culling. Additive kinds are batched in one composite pass. */
  draw(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
    // pass 0: the shadows of smoke in the air, down the sun's way on the ground (left out when the picture has to be cheap)
    if (this.cap === QUALITY_CAPS[0]) { const D = this.puffs(0x05101a); if (D) for (let i = 0; i < this.n; i++) {
      const h = this.high[i]; if (this.kind[i] !== PK.Smoke || !h) continue; const x = this.x[i] + SUN.x * FLY * h, y = this.y[i] + (SUN.y * FLY + LIFT) * h; if (x < x0 || y < y0 || x > x1 || y > y1) continue;
      const u = this.life[i] / this.max[i], s = this.size[i] * 1.1; ctx.globalAlpha = Math.min(1, (1 - u) * 10) * Math.min(1, u * 1.7) * 0.17 / (1 + h / 1400); ctx.drawImage(D[i & 3], x - s, y - s, s * 2, s * 2);
    } }
    // pass 1: normal blend (dust, pollen, leaves)
    for (let i = 0; i < this.n; i++) {
      const k = this.kind[i]; if (k === PK.Glow || k === PK.Ember) continue;
      const x = this.x[i], y = this.y[i]; if (x < x0 || y < y0 || x > x1 || y > y1) continue;
      const a = Math.min(1, this.life[i] / this.max[i] * 1.5), s = this.size[i], c = this.color[i];
      if (k === PK.Smoke) {
        const u = this.life[i] / this.max[i], P = this.puffs(c); if (!P) continue; ctx.globalAlpha = Math.min(1, (1 - u) * 14) * Math.min(1, u * 1.7) * 0.8; const q = this.rot[i];
        ctx.save(); ctx.translate(x, y); ctx.rotate(q - 3.14); ctx.drawImage(P[(q * 97 | 0) & 3], -s, -s, s * 2, s * 2); ctx.restore(); continue;
      }
      ctx.globalAlpha = k === PK.Dust ? a * 0.45 : a * 0.85;
      ctx.fillStyle = `#${c.toString(16).padStart(6, '0')}`;
      if (k === PK.Leaf) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(this.rot[i]);
        ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.45, 0, 0, 6.283); ctx.fill(); ctx.restore();
      } else { ctx.beginPath(); ctx.arc(x, y, s, 0, 6.283); ctx.fill(); }
    }
    // pass 2: additive glow
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < this.n; i++) {
      const k = this.kind[i]; if (k !== PK.Glow && k !== PK.Ember) continue;
      const x = this.x[i], y = this.y[i]; if (x < x0 || y < y0 || x > x1 || y > y1) continue;
      const a = this.life[i] / this.max[i], s = this.size[i] * (0.5 + a * 0.5);
      ctx.globalAlpha = a;
      ctx.drawImage(this.glow(this.color[i]), x - s, y - s, s * 2, s * 2);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }
}
