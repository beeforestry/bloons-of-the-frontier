// t202: the Futuristic Beekeeper's smoke in first person: each cloud is a handful of soft billboards rolling outward from where he
// dropped it, plus a thin trail from the chimney on his back. One instanced draw for all of it.
// t292: billows from the gas simulation, lit by sun, sky and blasts, sorted from far to near and drawn with the other smoke (on High and Ultra at half the size).
import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Vfx3D } from './vfx3d';
import type { FxBatch } from './vfxMat';

const MAX = 1000, tint = (k: number, ...h: number[]) => h.map((c) => new THREE.Color(c).multiplyScalar(k));
const COLS = tint(1.15, 0xb3a284, 0xa39c90, 0x968f83, 0xb8a683), MINE = tint(1.15, 0xd9a0cf, 0xc48fc0, 0xb583b4, 0xe0b0d6); // t236: a charmed Beekeeper's smoke
export class SmokeFx {
  private b: FxBatch; private trail: { x: number; y: number; z: number; t: number }[] = []; private trailT = 0;
  constructor(private vfx: Vfx3D, private per: number) { this.b = vfx.cloud(MAX, 'beekeeper-smoke'); }
  get mesh() { return this.b.mesh; }
  get live() { return this.b.n; }
  update(g: Game, S: number, cam: THREE.Camera, dt: number, h: (x: number, y: number) => number, /** t240: the hive sees through its own smoke */ thin = 1) {
    const B = this.b, E = cam.position; B.n = 0; const put = (x: number, y: number, z: number, fl: number, s: number, a: number, spin: number, frame: number, col: THREE.Color, /** how much light gets to it inside its cloud */ sh = 1) => {
      if (a <= 0.01) return; const near = Math.min(1, Math.hypot(x - E.x, y - E.y, z - E.z) / (s * 0.5) - 0.5); if (near <= 0.03) return; // thin out right at the lens, where it is only a veil over everything
      B.put(x, y, z, fl, s * 1.2, s * 1.2, spin, 0, col.r * sh, col.g * sh, col.b * sh, a * near, 2, frame, 0, 0.1, 0, 0, 0, 0);
    };
    const sun = this.vfx.sunDir;
    for (const c of g.smokeClouds) {
      const R = c.r * S, grow = Math.min(1, 0.3 + c.t * 0.9), k = Math.min(1, c.t / 0.5) * Math.min(1, (c.dur - c.t) / 1.4), gy = h(c.x, c.y), n1 = Math.round(this.per * Math.max(1, Math.min(this.per > 12 ? 4 : 2.6, (R / 6.5) ** 1.5))); // t224: a wide cloud gets more billows, not thinner ones
      for (let i = 0; i < n1; i++) { // low billows roll outward along the ground, a few climb in the middle; each sits high enough not to be cut by the ground
        const a = i * 2.39996 + c.x, u = Math.sqrt((i + 0.3) / n1), d = R * 0.85 * u * grow, x = c.x * S + Math.cos(a) * d, z = c.y * S + Math.sin(a) * d, j = (i * 0.37) % 1, s = Math.min(5 + Math.max(0, R - 14) * 0.22, R * 0.7) * (0.75 + 0.5 * j) * (0.55 + 0.45 * grow);
        const up = (1 - u * 0.6) * 1.5 * j + Math.min(10, c.t) * 0.13, sh = (0.5 + 0.55 * Math.min(1, Math.max(0, 0.3 + 0.75 * u * grow * (Math.cos(a) * sun.x + Math.sin(a) * sun.z) + up * 0.28))) * (0.84 + 0.3 * ((i * 0.618) % 1)); // the side of the sun and the top bright, the far side and the foot in its own shade
        put(x, gy + s * 0.3 + up, z, gy - 0.3, s, this.vfx.share(i, k * (c.mine ? 1 : thin) * (i % 3 ? 0.8 : 1.45) * (1 - 0.15 * u)), a + c.t * (i % 2 ? 0.1 : -0.08), 20 + 9 * Math.sin(c.t * 0.35 + i * 1.7) + Math.min(8, c.t), (c.mine ? MINE : COLS)[i % 4], sh);
      }
    }
    this.trailT -= dt;
    if (this.trailT <= 0 && dt > 0) { this.trailT = 0.14; for (const e of g.enemies) if (e.alive && e.data.smoker && (e.x * S - cam.position.x) ** 2 + (e.y * S - cam.position.z) ** 2 < 1600) { const c = Math.cos(e.ang), s = Math.sin(e.ang); this.trail.push({ x: e.x * S - c * 0.42 - s * 0.08, y: h(e.x, e.y) + 2.0, z: e.y * S - s * 0.42 + c * 0.08, t: 0 }); } }
    for (const p of this.trail) { p.t += dt; put(p.x + Math.sin(p.t * 2 + p.z) * 0.1 * p.t, p.y + p.t * 0.45, p.z + Math.cos(p.t * 1.7 + p.x) * 0.1 * p.t, -1e9, 0.3 + p.t * 0.75, 0.55 * (1 - p.t / 1.8), p.x * 9 + p.t, 6 + p.t * 22, COLS[1]); }
    this.trail = this.trail.filter((p) => p.t < 1.8);
    B.sortFar(E.x, E.y, E.z); this.vfx.extra += B.cull(cam as THREE.PerspectiveCamera); B.flush();
  }
}
