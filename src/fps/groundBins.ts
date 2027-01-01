// Which triangles of a ground mesh lie where: offsets into its index, sorted into squares, so a crater (craters3d.ts) looks at the few
// around it and not at the whole land. Made once per mesh, in short pieces.
import * as THREE from 'three';
import type { Steps } from './slices';

/** Triangles reaching further than this from their first corner are kept apart and always looked at. */
const REACH = 12;
export class GroundBins {
  /** size of a square (m): a divisor or multiple of `tile` */ cell = 6; private x0 = 0; private z0 = 0; private w = 0; private h = 0; private from = new Uint32Array(1); private at = new Uint32Array(0); private wide: number[] = []; private isWide = new Set<number>();
  /** the ray index may still re-sort the triangles: a different one means this is out of date */ tree: unknown = null;
  static *make(geo: THREE.BufferGeometry & { boundsTree?: unknown }, tile: number): Steps<GroundBins> {
    const b = new GroundBins(), I = geo.index!.array, P = geo.getAttribute('position'), n = I.length; b.tree = geo.boundsTree; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; if (i % 16384 === 16383) yield; }
    b.cell = tile / 4; while (((x1 - x0) / b.cell + 8) * ((z1 - z0) / b.cell + 8) > 1e6) b.cell *= 2; const t = Math.max(tile, b.cell); b.x0 = Math.floor(x0 / t) * t; b.z0 = Math.floor(z0 / t) * t; b.w = Math.floor((x1 - b.x0) / b.cell) + 1; b.h = Math.floor((z1 - b.z0) / b.cell) + 1;
    const key = new Int32Array(Math.ceil(n / 3)), from = new Uint32Array(b.w * b.h + 1);
    for (let o = 0; o < n; o += 3) {
      const p = I[o], q = I[o + 1], r = I[o + 2], x = P.getX(p), z = P.getZ(p), k = Math.floor((z - b.z0) / b.cell) * b.w + Math.floor((x - b.x0) / b.cell); key[o / 3] = k; from[k + 1]++;
      // (one with no surface may be cut out just now, by a tunnel: how far it reaches isn't known)
      if (p === q || q === r || p === r || Math.max(Math.abs(P.getX(q) - x), Math.abs(P.getX(r) - x), Math.abs(P.getZ(q) - z), Math.abs(P.getZ(r) - z)) > REACH) { b.wide.push(o); b.isWide.add(o); } if (o % 24576 === 0) yield;
    }
    for (let i = 1; i < from.length; i++) from[i] += from[i - 1]; b.from = from; b.at = new Uint32Array(from[from.length - 1]); const put = from.slice(0, -1); yield;
    for (let o = 0; o < n; o += 3) { b.at[put[key[o / 3]]++] = o; if (o % 49152 === 0) yield; }
    return b;
  }
  /** Every triangle that may touch one of these circles (mesh coordinates), once each. */
  near(spots: readonly { x: number; z: number; r: number }[], f: (o: number) => void) {
    const C = this.cell, done = new Set<number>(); for (const o of this.wide) f(o);
    for (const s of spots) { const R = s.r + REACH; for (let j = Math.max(0, Math.floor((s.z - R - this.z0) / C)); j <= Math.min(this.h - 1, Math.floor((s.z + R - this.z0) / C)); j++) for (let i = Math.max(0, Math.floor((s.x - R - this.x0) / C)); i <= Math.min(this.w - 1, Math.floor((s.x + R - this.x0) / C)); i++) {
      const k = j * this.w + i; if (done.has(k)) continue; done.add(k); for (let n = this.from[k]; n < this.from[k + 1]; n++) { const o = this.at[n]; if (!this.isWide.has(o)) f(o); } } }
  }
  /** The triangles whose first corner lies in tile (i, j) of `size` metres, counted from the mesh's own origin. */
  tile(i: number, j: number, size: number): number[] {
    const C = this.cell, out: number[] = []; for (let v = Math.max(0, Math.round((j * size - this.z0) / C)); v < Math.min(this.h, Math.round(((j + 1) * size - this.z0) / C)); v++) for (let u = Math.max(0, Math.round((i * size - this.x0) / C)); u < Math.min(this.w, Math.round(((i + 1) * size - this.x0) / C)); u++) { const k = v * this.w + u; for (let n = this.from[k]; n < this.from[k + 1]; n++) out.push(this.at[n]); }
    return out;
  }
  /** All tiles of `size` metres with anything in them. */
  tiles(size: number): string[] {
    const s = new Set<string>(); for (let v = 0; v < this.h; v++) for (let u = 0; u < this.w; u++) { const k = v * this.w + u; if (this.from[k + 1] > this.from[k]) s.add(Math.floor((this.x0 + (u + 0.5) * this.cell) / size) + ',' + Math.floor((this.z0 + (v + 0.5) * this.cell) / size)); } return [...s];
  }
}
