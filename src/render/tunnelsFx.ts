// t288: tunnels on the map: the two open ramps going down into the dark, and a faint dashed line where the passage runs under the grass.
import type { Game } from '../game/Game';
import { TUNNEL, spot } from '../data/tunnels';
export function drawTunnels(q: CanvasRenderingContext2D, g: Game, seen: (x: number, y: number, m: number) => boolean) {
  const S = g.map.mpp ?? 0.05; for (const T of g.tunnels.list) { const mid = spot(T, T.len / 2, 0, S); if (!seen(mid.x, mid.y, T.len / S)) continue; const w = TUNNEL.w / S, r = TUNNEL.ramp / S, L = T.len / S;
    q.save(); q.translate(T.x, T.y); q.rotate(T.a); q.strokeStyle = 'rgba(40,28,14,0.35)'; q.lineWidth = 1.5; q.setLineDash([8, 7]); for (const s of [-w, w]) { q.beginPath(); q.moveTo(r, s); q.lineTo(L - r, s); q.stroke(); } q.setLineDash([]);
    for (const e of [0, 1]) { q.save(); if (e) { q.translate(L, 0); q.scale(-1, 1); } q.fillStyle = 'rgba(122,92,56,0.9)'; q.beginPath(); for (let i = 0; i <= 26; i++) { const u = i / 26, side = u < 0.5 ? -1 : 1, t = (u < 0.5 ? u * 2 : 2 - u * 2) * (r + 5), n = Math.abs(Math.sin(i * 2.3 + T.id)) * 4; q.lineTo(t - 2, side * (w + 3 + n)); } q.fill();
      const k = q.createLinearGradient(0, 0, r, 0); k.addColorStop(0, '#8b6a42'); k.addColorStop(0.55, '#4b3823'); k.addColorStop(1, '#120c06'); q.fillStyle = k; q.fillRect(0, -w, r, 2 * w); q.fillStyle = '#7a5a36'; q.fillRect(r - 3, -w - 3, 5, 2 * w + 6); q.fillStyle = 'rgba(0,0,0,0.35)'; q.fillRect(0, -w, r, 3); q.restore(); }
    q.restore(); }
}
