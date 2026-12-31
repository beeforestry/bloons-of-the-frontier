// t265: a Mender Beetle's pulse on the map: a green wave over the ground, beads of light to whoever it heals, and small plus signs rising from
// them. The dashed ring round the beetle is how far it reaches. The rules are in game/mender.ts; this only draws.
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { MEND, type Pulse } from '../game/mender';

const COL = '61,240,120', PINK = '255,140,225', TAU = Math.PI * 2;
const out = (v: number) => 1 - (1 - v) ** 3;
type See = (x: number, y: number, pad?: number) => boolean;
let bead: HTMLCanvasElement | null = null;
/** A soft green light, made once. */
function glow(): HTMLCanvasElement {
  if (bead) return bead; const c = document.createElement('canvas'), x = (c.width = c.height = 64, c.getContext('2d')!), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(240,255,235,1)'); g.addColorStop(0.22, `rgba(130,255,160,0.85)`); g.addColorStop(0.55, `rgba(${COL},0.28)`); g.addColorStop(1, `rgba(${COL},0)`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (bead = c);
}
/** Under everybody's feet: how far each Mender reaches, and the waves. */
export function mendGround(c: CanvasRenderingContext2D, g: Game, see: See) {
  for (const list of [g.enemies, g.allies]) for (const e of list) if (e.alive && e.data.mender) {
    const r = g.menders.reach(e), k = g.menders.swell(e); if (!see(e.x, e.y, r)) continue; c.save(); c.globalAlpha = 0.26 + 0.4 * k; c.strokeStyle = `rgb(${e.ally ? PINK : COL})`; c.lineWidth = 2 + 1.5 * k; c.setLineDash([9, 11]); c.lineDashOffset = -g.time * 9; c.beginPath(); c.arc(e.x, e.y, r, 0, TAU); c.stroke(); c.restore();
  }
  for (const p of g.menders.pulses) {
    const t = (g.time - p.at) / (MEND.show * 0.72); if (t < 0 || t >= 1 || !see(p.x, p.y, p.r)) continue; const R = p.r * out(t), a = (1 - t) ** 1.3, gr = c.createRadialGradient(p.x, p.y, R * 0.35, p.x, p.y, R);
    gr.addColorStop(0, `rgba(${COL},0)`); gr.addColorStop(0.8, `rgba(${COL},${0.16 * a})`); gr.addColorStop(1, `rgba(${COL},${0.42 * a})`); c.fillStyle = gr; c.beginPath(); c.arc(p.x, p.y, R, 0, TAU); c.fill();
    c.strokeStyle = `rgba(205,255,205,${0.85 * a})`; c.lineWidth = 1.5 + 4 * a; c.stroke();
  }
}
/** The beetle itself: its glands light up before a pulse. */
export function mendGlow(c: CanvasRenderingContext2D, g: Game, e: Enemy, y: number, w: number) {
  const k = g.menders.swell(e), s = w * (0.5 + 0.08 * Math.sin(g.time * 3 + e.uid) + 0.9 * k), b = e.ang + Math.PI; if (g.reduceFlash && k) return;
  c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.3 + 0.6 * k; c.drawImage(glow(), e.x + Math.cos(b) * w * 0.13 - s / 2, y + Math.sin(b) * w * 0.13 - s / 2, s, s); c.restore();
}
/** Over everybody: light on its way to whoever is healed, then plus signs. `few` = keep it cheap. */
export function mendAir(c: CanvasRenderingContext2D, g: Game, see: See, few: boolean) {
  for (const p of g.menders.pulses) if (see(p.x, p.y, p.r + 60)) one(c, g, p, few);
}
function one(c: CanvasRenderingContext2D, g: Game, p: Pulse, few: boolean) {
  const t = g.time - p.at; if (t < 0 || t > MEND.show) return; const im = glow(), n = few ? 2 : 4; c.save();
  for (const [i, h] of p.hits.entries()) {
    if (i >= (few ? 14 : 40) || !h.o.alive) continue; const { x, y } = h.o, dx = x - p.x, dy = y - p.y, bend = ((i % 2) * 2 - 1) * 0.16; c.globalCompositeOperation = 'lighter';
    for (let j = 0; j < n; j++) { const u = (t - j * 0.045) / 0.38; if (u <= 0 || u >= 1) continue; const q = u * u * (3 - 2 * u), w = Math.sin(q * Math.PI) * bend, s = 17 - j * 3; c.globalAlpha = 0.95 - j * 0.18; c.drawImage(im, p.x + dx * q - dy * w - s / 2, p.y + dy * q + dx * w - 8 - s / 2, s, s); }
    const v = (t - 0.3) / (MEND.show - 0.3); if (v <= 0) continue; const S = (h.layer ? 74 : 52) * (0.7 + 0.5 * v); c.globalAlpha = (1 - v) * (g.reduceFlash ? 0.35 : 0.75); c.drawImage(im, x - S / 2, y - 6 - S / 2, S, S);
    c.globalCompositeOperation = 'source-over'; for (let j = 0; j < (few ? 1 : 3); j++) { const a = Math.max(0, 1 - v * 1.05), px = x + ((j * 0.62 + i * 0.37) % 1 - 0.5) * 34, py = y - 10 - v * (24 + j * 9) + j * 5, s = 4.4 - j * 0.7; c.globalAlpha = a; c.fillStyle = '#0c3d1c'; c.fillRect(px - s - 1, py - 2.2, 2 * s + 2, 4.4); c.fillRect(px - 2.2, py - s - 1, 4.4, 2 * s + 2); c.fillStyle = '#a8ffba'; c.fillRect(px - s, py - 1.3, 2 * s, 2.6); c.fillRect(px - 1.3, py - s, 2.6, 2 * s); }
  }
  c.restore();
}
