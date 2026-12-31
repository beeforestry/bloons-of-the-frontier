// t255: the Shield Warden's shield on the map: the plates of fps/shellMesh.ts seen from the map's own height (70 degrees up), painted once per look.
import { SHELL, plateCracks, plateState, shellPlates } from '../fps/shellMesh';

/** Canvas px per unit of the model, and the canvas' half side. */
const U = 96, H = 124, UP = Math.sin(70 * Math.PI / 180), LOW = Math.cos(70 * Math.PI / 180), done = new Map<number, HTMLCanvasElement>();
/** Half the picture's side in units of the model. */
export const SHELL_HALF = H / U;
/** The shield in one look, facing right (turn it with the bug). */
export function shellArt(stage: number): HTMLCanvasElement {
  const got = done.get(stage); if (got) return got; const b = document.createElement('canvas'); b.width = b.height = H * 2; const c = b.getContext('2d')!, X = (p: number[]) => H + (p[0] - SHELL.at[0]) * U, Y = (p: number[]) => H + p[2] * U * UP - (p[1] - SHELL.at[1]) * U * LOW;
  const path = (r: number[][], k = 1, m: number[] = r[0]) => { c.beginPath(); r.forEach((p, i) => { const x = X(m) + (X(p) - X(m)) * k, y = Y(m) + (Y(p) - Y(m)) * k; if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); };
  c.lineJoin = c.lineCap = 'round';
  shellPlates().forEach((p, i) => {
    const n = [(p.mid[1] - SHELL.at[1]) / SHELL.r[1], p.mid[2] / SHELL.r[2]], see = n[0] * UP + n[1] * LOW; if (see < 0.02) return; // the far side
    const st = plateState(p, stage), side = 1 - see; // edge on, glass looks thicker
    if (st === 'gone') { c.fillStyle = 'rgba(190,248,255,.5)'; const a = p.rim[i % p.rim.length], d = p.rim[(i + 1) % p.rim.length]; if (i % 3) { c.beginPath(); c.moveTo(X(a), Y(a)); c.lineTo(X(d), Y(d)); c.lineTo(X(p.mid) * 0.4 + X(a) * 0.6, Y(p.mid) * 0.4 + Y(a) * 0.6); c.fill(); } return; }
    path(p.rim, 0.95, p.mid); c.fillStyle = st === 'cracked' ? `rgba(150,235,255,${0.2 + 0.25 * side})` : `rgba(80,205,250,${0.1 + 0.34 * side})`; c.fill();
    c.strokeStyle = `rgba(190,250,255,${0.55 + 0.35 * side})`; c.lineWidth = 2.4; c.stroke();
    if (st === 'cracked') { c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 2.1; for (const l of plateCracks(p, i + 1)) { c.beginPath(); l.forEach((q, k) => (k ? c.lineTo(X(q), Y(q)) : c.moveTo(X(q), Y(q)))); c.stroke(); } }
  });
  const gr = c.createRadialGradient(H - 34, H - 46, 2, H - 34, H - 46, 46); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.globalCompositeOperation = 'source-atop'; c.fillStyle = gr; c.fillRect(0, 0, H * 2, H * 2); // the sun on it
  done.set(stage, b); return b;
}
