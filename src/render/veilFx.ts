// t286: the thick heart of the Beekeeper's smoke on the map, seen from above: billows rolling over each other, lit by the map's sun, with a shadow
// on the ground. Bugs hidden in it show only as shapes; whoever can still be shot is drawn on top of it (Renderer). Rules: game/veil.ts.
import type { Game } from '../game/Game';
import type { Veil } from '../game/veil';
import { billow, smokeSoon } from './billow';
import { SUN } from './tidebreakerArt';

const N = 5;
let art: HTMLCanvasElement[] = [], shade: HTMLCanvasElement | null = null;
/** One more picture of the set; true once there is one to draw with. */
function make() {
  if (art.length < N) { const L = Math.hypot(SUN.x, SUN.y) || 1; art.push(billow(176, art.length + 1, [-SUN.x / L, -SUN.y / L, 0.75], [104, 92, 80], [190, 175, 152], [252, 244, 226])); }
  if (shade) return; const c = (shade = document.createElement('canvas')); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, 'rgba(18,14,10,0.9)'); g.addColorStop(0.62, 'rgba(18,14,10,0.62)'); g.addColorStop(1, 'rgba(18,14,10,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
}
export function clearVeilArt() { art = []; shade = null; }
type See = (x: number, y: number, pad?: number) => boolean;
/** On the ground, under everybody: its shadow. */
export function veilShade(c: CanvasRenderingContext2D, g: Game, see: See, night: number) {
  if (art.length < N && smokeSoon(g)) make(); if (!g.veils.list.length) return;
  for (const v of g.veils.list) if (see(v.x, v.y, v.r * 1.5)) { const R = g.veils.reach(v) * 1.06, h = R * 0.5; c.save(); c.globalAlpha *= 0.62 * g.veils.thick(v) * (1 - 0.6 * night); c.drawImage(shade!, v.x + SUN.x * h - R * 1.1, v.y + SUN.y * h - R * 1.1, R * 2.2, R * 2.2); c.restore(); }
}
/** Over everybody on the ground. `few` = keep it cheap. */
export function veilAir(c: CanvasRenderingContext2D, g: Game, see: See, few: boolean) {
  for (const v of g.veils.list) if (see(v.x, v.y, v.r * 1.5)) cloud(c, g, v, few);
}
function cloud(c: CanvasRenderingContext2D, g: Game, v: Veil, few: boolean) {
  const A = art, R = g.veils.reach(v), k = g.veils.thick(v), n = few ? 10 : 20, gone = 1 - Math.min(1, (v.dur - v.t) / 1.5), hit = Math.max(0, 1 - (g.time - v.hitAt) / 0.5), wide = 1 + 0.35 * gone + 0.1 * hit; c.save();
  c.globalAlpha = 0.7 * k * (1 - gone); c.drawImage(A[v.id % A.length], v.x - R * 1.08, v.y - R * 1.08, R * 2.16, R * 2.16); // no holes in the middle while it hides somebody
  for (let j = 0; j < n; j++) { // the outer ones first, the heads in the middle on top; they roll outward and turn a little
    const i = n - 1 - j, u = Math.sqrt((i + 0.35) / n), q = (v.t * 0.05 + i * 0.37) % 1, a = i * 2.39996 + v.id * 1.7 + v.t * 0.05 + 0.05 * Math.sin(v.t * 0.9 + i * 2), d = R * 0.72 * u * wide, s = R * (1.12 - 0.3 * u) * (0.9 + 0.2 * ((i * 0.61 + v.id * 0.3) % 1)) * (1 + 0.08 * Math.sin(v.t * 1.3 + i)) * (0.8 + 0.2 * k) * (1 + 0.3 * gone);
    const x = v.x + Math.cos(a) * d + gone * gone * R * 0.35 * (0.6 + 0.8 * q), y = v.y + Math.sin(a) * d - gone * gone * R * 0.2; // what is left of it drifts off with the wind
    c.globalAlpha = k * (few ? 0.76 : 0.66) * (1 - 0.35 * hit * u); c.translate(x, y); const t = Math.sin(i * 5.1 + v.id + v.t * 0.22) * 0.3; c.rotate(t); c.drawImage(A[(i + v.id) % A.length], -s / 2, -s / 2, s, s); c.rotate(-t); c.translate(-x, -y);
  }
  c.restore();
}
