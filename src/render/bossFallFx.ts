// t282: what flies off a big boss on its way down, seen from above (the movement and the moments come from game/bossFall.ts).
import type { Beat, BossFall } from '../game/bossFall';
import type { Fx2D } from './fx2d';
import { LIFT } from './tidebreakerArt';

/** One of its moments at (x, y), map px. `u` = map px per unit of its model, `up` = px it is above the ground, `k` = 1, less on a slow device. */
export function beat2d(fx: Fx2D, f: BossFall, b: Beat, x: number, y: number, u: number, up: number, k: number, wet: boolean) {
  const R = 2.3 * u * b.r, r = Math.random, Y = y - up * LIFT, n = (m: number) => Math.max(1, Math.round(m * k));
  const ring = (rad: number, s: number, m: number) => { for (let i = 0, N = n(m); i < N; i++) { const a = (i / N) * 6.283 + r() * 0.5; fx.dust(x + Math.cos(a) * rad * 0.55, y + Math.sin(a) * rad * 0.48, rad * 0.34, Math.cos(a) * s, Math.sin(a) * s * 0.86); } };
  if (b.k === 'thud') { if (wet) fx.blow(x, y, Math.min(60, R), 'step', k); else { fx.blow(x, y, R * 0.75, b.r > 0.8 ? 'earth' : 'step', k); ring(R, R * 1.5, b.r > 0.8 ? 18 : 9); } }
  else if (b.k === 'bile') { fx.blow(x, Y, R * 1.05, 'acid', k); for (let i = 0, N = n(b.r > 0.8 ? 8 : 3); i < N; i++) { const a = r() * 6.283, d = R * (0.7 + r() * 0.75); fx.blow(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85, R * (0.14 + r() * 0.17), 'acid', k * 0.35); } }
  else if (b.k === 'fire') fx.explosion(x, Y, Math.max(16, R * 0.8), true, 0.8, k * 0.8);
  else if (b.k === 'sparks') { for (let i = 0; i < n(4); i++) fx.sparks(x + (r() - 0.5) * R, Y + (r() - 0.5) * R * 0.8, n(7)); fx.explosion(x, Y, Math.max(12, R * 0.35), true, 0.6, k * 0.4); }
  else if (b.k === 'gas') fx.sparks(x, Y, n(8), '#fff4dc');
  else if (b.k === 'rip') { fx.explosion(x, Y, Math.max(20, R * 0.5), true, 0.9, k); for (let i = 0; i < n(5); i++) fx.sparks(x + (r() - 0.5) * R * 0.5, Y + (r() - 0.5) * R, n(6)); }
  else for (let i = 0, N = n(14); i < N; i++) { const a = (i / N) * 6.283; fx.sparks(x + Math.cos(a) * R * (0.5 + r() * 0.5), Y + Math.sin(a) * R * (0.45 + r() * 0.4), 1, '#eef2f6'); } // threads drawn tight
}
/** Every frame: air out of a blimp that was let go, acid fizzing under an empty hide, smoke off a dead machine. */
export function trail2d(fx: Fx2D, f: BossFall, q: number, x: number, y: number, yaw: number, u: number, up: number, k: number, dt: number) {
  const r = Math.random, Y = y - up * LIFT, on = (n: number) => r() < dt * n * k; if (dt <= 0) return;
  if (f.id === 'boss_zeppelin' && q < 0.68) { if (on(45)) { const a = yaw + Math.PI + (r() - 0.5) * 0.5; fx.dust(x - Math.cos(yaw) * 3 * u * (1 - 0.15 * q), Y - Math.sin(yaw) * 3 * u * (1 - 0.15 * q), u * 0.42, Math.cos(a) * 150, Math.sin(a) * 130); } }
  else if (f.id === 'bile_titan' && q > 0.5) { if (on(7 * (1 - Math.min(1, (f.t - f.kind.move) / f.kind.lie)))) { const a = r() * 6.283, d = (1.3 + r() * 1.7) * u; fx.blow(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, u * (0.12 + r() * 0.16), 'acid', 0.2); } }
  else if (f.kind.smoke && q > 0.6 && on(13 * Math.max(0, 1 - (f.t - f.kind.move) / f.kind.lie))) { const [b, l] = f.kind.smoke; fx.fume(x + (Math.cos(yaw) * b + Math.sin(yaw) * l) * u, Y + (Math.sin(yaw) * b - Math.cos(yaw) * l) * u, u * 0.75); }
}
