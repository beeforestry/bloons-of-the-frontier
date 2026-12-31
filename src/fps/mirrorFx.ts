// t270: what the player hunted by a Mirror Stalker sees and hears on their own screen: the edges go dark and a heart beats faster the closer it is while they look
// away, and the screen cracks like a mirror when it touches them.
import type { Voice } from '../audio/bank';

export class MirrorFx {
  private dark = document.createElement('div'); private glass = document.createElement('canvas'); private v = 0; private beatT = 0; private crackT = 0; /** tests */ beats = 0; cracks = 0;
  constructor(private root: HTMLElement, private play: (n: Voice, k?: number) => void, private calm: () => boolean) {
    this.dark.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:1;background:radial-gradient(ellipse at center,transparent 48%,rgba(14,12,22,.55) 80%,rgba(6,5,12,.92) 100%)';
    this.glass.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;opacity:0;z-index:3'; root.append(this.dark, this.glass);
  }
  /** `near` = metres to it (null = none about, or not yet seen once), `seen` = it is on the screen. */
  update(dt: number, near: number | null, seen: boolean) {
    const k = near == null ? 0 : Math.max(0, Math.min(1, (24 - near) / 21)), to = k * (seen ? 0.3 : 0.9); this.v += (to - this.v) * Math.min(1, dt * (to > this.v ? 2.5 : 6));
    if (Math.abs(+this.dark.style.opacity - this.v) > 0.01) this.dark.style.opacity = this.v.toFixed(2);
    if (k > 0 && dt > 0 && (this.beatT -= dt) <= 0) { this.beatT = 1.25 - 0.75 * k; this.beats++; this.play('m_heart', (0.45 + 0.55 * k) * (seen ? 0.55 : 1)); }
    if (this.crackT > 0) { this.crackT -= dt; this.glass.style.opacity = Math.max(0, Math.min(1, this.crackT / 1.1)).toFixed(2); }
  }
  /** It got them. */
  crack() {
    this.cracks++; this.crackT = 2.6; const w = (this.glass.width = 960), h = (this.glass.height = Math.max(200, Math.round((960 * this.root.clientHeight) / Math.max(1, this.root.clientWidth)))), c = this.glass.getContext('2d'); if (!c) return;
    const x0 = w * 0.5 + (Math.random() - 0.5) * 80, y0 = h * 0.45, R = Math.hypot(w, h) * 0.62, N = 19, rays: [number, number][][] = [];
    c.fillStyle = 'rgba(10,9,16,.5)'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < N; i++) { const a0 = (i + Math.random() * 0.55) / N * Math.PI * 2; const L: [number, number][] = [[x0, y0]]; for (let r = 14; r < R * 1.4; r *= 1.5) { const a = a0 + (Math.random() - 0.5) * 0.16; L.push([x0 + Math.cos(a) * r, y0 + Math.sin(a) * r]); } rays.push(L); }
    const line = (L: [number, number][], wide: number, col: string) => { c.strokeStyle = col; c.lineWidth = wide; c.beginPath(); L.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); };
    for (let i = 0; i < N; i++) { const A = rays[i], B = rays[(i + 1) % N]; // panes that catch the light differently, then the cracks between them
      for (let j = 1; j < Math.min(A.length, B.length); j++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '225,235,250' : '20,18,32'},${(Math.random() * (this.calm() ? 0.08 : 0.16)).toFixed(3)})`; c.beginPath(); c.moveTo(...A[j - 1]); c.lineTo(...A[j]); c.lineTo(...B[j]); c.lineTo(...B[j - 1]); c.fill(); if (Math.random() < 0.5) line([A[j], B[j]], 1.2, 'rgba(235,242,255,.6)'); }
      line(A, 3.4, 'rgba(12,10,20,.75)'); line(A, 1.5, 'rgba(240,246,255,.9)'); }
    this.glass.style.opacity = '1';
  }
  dispose() { this.dark.remove(); this.glass.remove(); }
}
