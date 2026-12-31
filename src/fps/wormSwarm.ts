// =============================================================================
// 3D VERLET WORM SWARM (t215): a living, liquid heap of wet red worms, one per Worm Swarm enemy.
//  Every worm is a chain of Verlet points (after Jakobsen's "Advanced Character Physics", the Hitman paper): position +
//  previous position, distance constraints, and a spatial hash grid so points of different worms push each other apart.
//  Nothing scripts the heap: an inward pull + gravity + that repulsion pile the worms up, a churn makes them pour outward
//  over the top and back in underneath, and a rolling drag (top faster than the bottom) carries the heap along like a wave.
//  Points rest on the terrain and on real boxes (barricades, crates, buildings, rocks, vehicles). Pushing into a steep face
//  turns into climbing along it, so the heap goes up one side and spills down the other.
//  Fixed 1/60 s steps with interpolated drawing: 30, 60 and 120 fps move the same. All state lives in typed arrays that are
//  allocated once; the loop creates no arrays or objects. One InstancedMesh: each instance is one body segment, bent in the vertex
//  shader between the tangents of its two points, so neighbours share their rim and the body is one smooth tube.
// =============================================================================
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import type { Game } from '../game/Game';
import { TOWER_SOLID_M, SOLID_M, PARKED_FOOT } from '../game/Game';
import { standH } from '../data/terrain';

const STEP = 1 / 60, MAX_SUB = 3;
const MAX_SWARMS = 20, SLOTS = MAX_SWARMS + 4; // spare slots: a split parent's worms stay readable while its children take them over
const R_MAX = 0.25; // int8 range of the per-end radius attribute (m)

interface Detail { nodes: number; parent: number; child: number; iters: number; seg: number; rad: number; sides: number; rows: number[]; lum: number }
const HIGH: Detail = { nodes: 8, parent: 36, child: 21, iters: 3, seg: 0.176, rad: 0.071, sides: 8, rows: [0, 0.1, 0.32, 0.66, 1], lum: 0.74 };
const LOW: Detail = { nodes: 6, parent: 20, child: 12, iters: 2, seg: 0.23, rad: 0.09, sides: 6, rows: [0, 0.14, 0.5, 1], lum: 1.3 }; // lum: no sky light on low quality, so the same hide needs more colour

/** Heap and crawl tuning (metres, seconds; a full-size swarm). */
const W = {
  grav: 12, pull: 14, pullR: 1.1,              // inward pull per metre, up to this far out: with gravity it sets the slope of the heap
  drag: 5, roll0: 0.74, roll1: 0.52,            // the heap's speed at the ground / extra at the top, as a share of the swarm's own speed
  churn: 6, swirl: 1.6, head: 11, drive: 3.4, wave: 13, waveHz: 1.75, waveLen: 1.15, squeeze: 0.13,
  gap: 1.2, stiff: 0.8, calm: 0.82, visc: 0.045,         // worm against worm: touching distance over the two radii, share of the overlap solved per step, how much of that is not turned into speed, stickiness
  climb: 2.7, climbMax: 11, steep: 0.78,        // m/s up a face; ny below this is a face
  bounce: 0.42, crawlFric: 0.16, regroup: 0.75, // landing after a blast; seconds on the ground before a thrown worm belongs to the heap again
};
/** Deep crimson to blood red, a few with a pinker hide. */
const PALETTE = [0x3a0a0b, 0x460c0e, 0x521012, 0x5a1513, 0x3f0d11, 0x601c17, 0x4a0e12, 0x5c2a1d, 0x30080a];

// Heights around each swarm: a scrolling window of world-aligned cells, so moving only samples the new edge.
const HN = 32, HC = 0.2, HI = 1 / HC;
// Spatial hash grid: cells one worm thickness wide, hashed into 16384 lists. The factors were picked by search: two cells that share a list
// are over 50 cells (8 m) apart, so a list never mixes neighbouring swarms. SIDE = the 13 neighbours on one side of a cell.
const HZ = 7517, HY = 2340, G_CELLS = 1 << 14, G_MASK = G_CELLS - 1;
const SIDE = new Int32Array(13); for (let y = 0, n = 0; y <= 1; y++) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) if (y || z > 0 || (z === 0 && x > 0)) SIDE[n++] = x + z * HZ + y * HY;
// Solid boxes / cylinders / domes near a swarm (metres): x, z, cos, sin, half x, half z, base, top
const OB_MAX = 14, OB = 9, OB_R = 4.6;
/** Drawn heights (m) of the towers a swarm crawls over; the rest are about a monkey's height. */
const TOWER_TOP: Record<string, number> = { unsc_depot: 1.5, unsc_firebase: 1.3, unsc_tank: 2.2, unsc_destroyer: 2.4, frost_wallnut_bastion: 1.9, tesla_coil: 2.2, arcane_obelisk: 2.4, langstrom_beebox: 1.3, banana_drop: 1.2, unsc_beacon: 0.5, hypno_shroom: 1.9 };
const WALL_H = [0.9, 1.4, 1.65]; // stone wall tiers, with the merlons

class Slot {
  e: Enemy | null = null; seen = 0; ghost = 0; kids = 0; worms = 0; child = false;
  sc = 1; scTo = 1; seq = 0; t = 0; act = 1;
  cx = 0; cy = 0; cz = 0; lx = 0; lz = 0; vx = 0; vz = 0; fx = 1; fz = 0;
  wx = 0; wz = 0; row = 0; filled = false; obN = 0; obT = 0; blast = 0;
  constructor(readonly base: number) {}
}

/** What the tests and the debug overlay read: made on demand, never in the loop. */
export interface WormStats {
  nodes: number; segs: number; meshes: number; instances: number; cap: number; tris: number; steps: number;
  swarms: { uid: number; worms: number; scale: number; height: number; radius: number; spread: number; onTop: number; pairs: number; overlap: number; deep: number; minGap: number; below: number; loose: number; speed: number; bad: number }[];
}

export class WormSwarm3D {
  private mesh: THREE.InstancedMesh; private geo: THREE.BufferGeometry; private mat: THREE.MeshStandardMaterial; private depth: THREE.MeshDepthMaterial;
  private readonly D: Detail; private readonly cap: number; private readonly N: number;
  private readonly slots: Slot[] = []; private readonly of = new Map<Enemy, Slot>();
  // points
  private readonly px: Float32Array; private readonly py: Float32Array; private readonly pz: Float32Array;
  private readonly ox: Float32Array; private readonly oy: Float32Array; private readonly oz: Float32Array;
  private readonly rx: Float32Array; private readonly ry: Float32Array; private readonly rz: Float32Array; // where the step began (drawing interpolates from here)
  private readonly rad: Float32Array; private readonly rest: Float32Array; private readonly fl: Float32Array; private readonly ao: Float32Array;
  private readonly nx: Float32Array; private readonly ny: Float32Array; private readonly nz: Float32Array; private readonly lip: Float32Array; // last contact: normal, and how high the face it is on goes
  private readonly on: Uint8Array; private readonly nb: Uint8Array; private readonly cover: Uint8Array;
  // worms: phase, place, orbit, bias along the way, length, colour rgb | how loose (thrown), how hot (just hit)
  private readonly seed: Float32Array; private readonly loose: Float32Array; private readonly hot: Float32Array;
  // spatial hash
  private readonly cellHead = new Int32Array(G_CELLS); private readonly nextNode: Int32Array; private readonly key: Int32Array; private readonly cellInv: number; private readonly reach: number;
  // surroundings
  private readonly hgt = new Float32Array(SLOTS * HN * HN); private readonly ob = new Float32Array(SLOTS * OB_MAX * OB);
  // draw buffers
  private readonly aM: Float32Array; private readonly aC: Float32Array; private readonly aB: Int8Array; private readonly bend: THREE.InstancedInterleavedBuffer;
  private readonly rM: Range = { start: 0, count: 0 }; private readonly rC: Range = { start: 0, count: 0 }; private readonly rB: Range = { start: 0, count: 0 };
  private readonly tint = new THREE.Color(); private readonly pal: Float32Array;
  private acc = 0; private lost = 0; private frame = 0; private steps = 0; private inst = 0; private rs = 1;

  constructor(private readonly scene: THREE.Scene, lowDetail: boolean) {
    const D = this.D = lowDetail ? LOW : HIGH, per = D.parent * D.nodes, n = SLOTS * per, f = () => new Float32Array(n);
    this.N = D.nodes; this.cap = MAX_SWARMS * D.parent * (D.nodes - 1);
    this.px = f(); this.py = f(); this.pz = f(); this.ox = f(); this.oy = f(); this.oz = f(); this.rx = f(); this.ry = f(); this.rz = f();
    this.rad = f(); this.rest = f(); this.fl = f(); this.ao = f(); this.nx = f(); this.ny = f(); this.nz = f(); this.lip = f();
    this.on = new Uint8Array(n); this.nb = new Uint8Array(n); this.cover = new Uint8Array(n); this.nextNode = new Int32Array(n); this.key = new Int32Array(n);
    this.seed = new Float32Array(SLOTS * D.parent * 8); this.loose = new Float32Array(SLOTS * D.parent); this.hot = new Float32Array(SLOTS * D.parent);
    this.cellInv = 1 / (D.rad * 1.9 * W.gap); this.reach = D.rad * 2.32 * W.gap;
    for (let i = 0; i < SLOTS; i++) this.slots.push(new Slot(i));
    this.pal = new Float32Array(PALETTE.length * 3); PALETTE.forEach((h, i) => { this.tint.setHex(h); this.pal[i * 3] = this.tint.r; this.pal[i * 3 + 1] = this.tint.g; this.pal[i * 3 + 2] = this.tint.b; });

    this.geo = segmentGeo(D.sides, D.rows);
    this.aB = new Int8Array(this.cap * 16); this.bend = new THREE.InstancedInterleavedBuffer(this.aB, 16); this.bend.setUsage(THREE.DynamicDrawUsage);
    ['aT0', 'aT1', 'aS0', 'aS1'].forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(this.bend, 4, i * 4, true)));
    this.mat = wormMaterial(lowDetail); this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); bendVertex(this.depth, true);
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, this.cap); this.mesh.name = 'worm-swarm';
    this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.castShadow = !lowDetail; this.mesh.receiveShadow = true; this.mesh.customDepthMaterial = this.depth;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.aM = this.mesh.instanceMatrix.array as Float32Array;
    this.aC = new Float32Array(this.cap * 3); this.mesh.instanceColor = new THREE.InstancedBufferAttribute(this.aC, 3); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.mesh);
  }

  update(dt: number, g: Game, S: number, enemies: Enemy[], elemTint: (e: Enemy) => number | null) {
    const slots = this.slots, n = Math.min(enemies.length, MAX_SWARMS); this.frame++;
    if (g.paused) dt = 0;
    // who is still here
    for (let i = 0; i < n; i++) { const s = this.of.get(enemies[i]); if (s && enemies[i].alive) s.seen = this.frame; }
    for (let i = 0; i < SLOTS; i++) {
      const s = slots[i];
      if (s.e && s.seen !== this.frame) { this.of.delete(s.e); s.e = null; s.ghost = 0.6; s.kids = 0; } // a parent that split hands its worms to its children below
      else if (!s.e && s.ghost > 0) s.ghost -= dt;
    }
    for (let i = 0; i < n; i++) if (enemies[i].alive && !this.of.has(enemies[i])) this.spawn(enemies[i], g, S);
    // fixed steps
    const t = this.acc + Math.max(0, dt); this.acc = Math.min(t, MAX_SUB * STEP + 1e-6); this.lost = t - this.acc > 1e-4 ? (t - this.acc) / dt : 0;
    const sub = Math.floor(this.acc / STEP + 1e-6); this.acc = Math.max(0, this.acc - sub * STEP);
    for (let i = 0; i < SLOTS; i++) if (slots[i].e) this.follow(slots[i], g, S, dt);
    for (let k = 1; k <= sub; k++) this.step(k / sub);
    // draw
    this.inst = 0; const a = sub || this.acc > 0 ? this.acc / STEP : 1;
    for (let i = 0; i < SLOTS; i++) if (slots[i].e) this.emit(slots[i], a, elemTint(slots[i].e!));
    this.upload();
  }

  // ------------------------------------------------------------------ life
  private spawn(e: Enemy, g: Game, S: number) {
    const slots = this.slots, x = e.x * S, z = e.y * S; let s: Slot | null = null, from: Slot | null = null, bd = 16;
    for (let i = 0; i < SLOTS; i++) { const q = slots[i]; if (!q.e && q.ghost > 0 && q.kids < 2) { const d = (q.cx - x) ** 2 + (q.cz - z) ** 2; if (d < bd) { bd = d; from = q; } } }
    for (let i = 0; i < SLOTS; i++) if (!slots[i].e && slots[i] !== from && (!s || slots[i].ghost < s.ghost)) s = slots[i];
    if (!s) return;
    const D = this.D, N = this.N, sc = (e.scaleMul || 1) * (e.ov?.brute ? 1.6 : 1);
    s.e = e; s.seen = this.frame; s.ghost = 0; s.child = e.isSplitChild; s.worms = e.isSplitChild ? D.child : D.parent;
    s.sc = from ? from.sc : sc; s.scTo = sc; s.seq = 0; s.act = 1; s.cx = s.lx = x; s.cz = s.lz = z; s.vx = from ? from.vx : 0; s.vz = from ? from.vz : 0; s.fx = Math.cos(e.ang); s.fz = Math.sin(e.ang);
    s.filled = false; s.obT = 0; s.blast = 0; this.of.set(e, s);
    this.window(s, g, S); this.gather(s, g, S); s.cy = this.floorAt(s, x, z);
    let r = ((e.uid * 2654435761) ^ 0x9e3779b9) >>> 0; const rnd = () => (r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296;
    s.t = rnd() * 10;
    const b0 = s.base * D.parent, sd = this.seed;
    for (let w = 0; w < s.worms; w++) {
      const q = (b0 + w) * 8, i0 = (b0 + w) * N, len = 0.86 + rnd() * 0.3, fat = 0.84 + rnd() * 0.3;
      if (from) { // the same worms, further on in life
        const k = ((w + from.kids * D.child) % from.worms), q0 = (from.base * D.parent + k) * 8, j0 = (from.base * D.parent + k) * N;
        for (let j = 0; j < 8; j++) sd[q + j] = sd[q0 + j];
        for (let j = 0; j < N; j++) for (const A of [this.px, this.py, this.pz, this.ox, this.oy, this.oz, this.rx, this.ry, this.rz, this.fl, this.ao]) A[i0 + j] = A[j0 + j];
      } else {
        sd[q] = rnd() * 6.2832; sd[q + 1] = rnd(); sd[q + 2] = (0.5 + rnd() * 0.8) * (rnd() < 0.5 ? -1 : 1); sd[q + 3] = rnd() * 2 - 1; sd[q + 4] = len;
        const c = Math.floor(rnd() * PALETTE.length) * 3, v = D.lum * (0.84 + rnd() * 0.32); for (let j = 0; j < 3; j++) sd[q + 5 + j] = this.pal[c + j] * v;
        const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * 0.75 * sc, a2 = a + 1.2 + rnd() * 2, hx = x + Math.cos(a) * d, hz = z + Math.sin(a) * d, L = D.seg * sc * len, lay = (0.1 + w * 0.02) * sc;
        for (let j = 0; j < N; j++) {
          const i = i0 + j, c2 = a2 + j * 0.35 * Math.sign(sd[q + 2]), nxp = j ? this.px[i - 1] + Math.cos(c2) * L : hx, nzp = j ? this.pz[i - 1] + Math.sin(c2) * L : hz;
          this.px[i] = this.ox[i] = this.rx[i] = nxp; this.pz[i] = this.oz[i] = this.rz[i] = nzp; this.fl[i] = this.floorAt(s, nxp, nzp); this.py[i] = this.oy[i] = this.ry[i] = this.fl[i] + lay; this.ao[i] = 1;
        }
      }
      for (let j = 0; j < N; j++) { const i = i0 + j; this.rad[i] = girth(j / (N - 1)) * D.rad * fat * s.sc; this.rest[i] = D.seg * len * s.sc; this.nx[i] = this.ny[i] = this.nz[i] = 0; this.on[i] = this.nb[i] = this.cover[i] = 0; }
      this.loose[b0 + w] = 0; this.hot[b0 + w] = 0;
    }
    if (from) from.kids++;
    // a co-op guest only sees "a swarm went, two came": burst them apart there too
    if (from && !e.scatterSeq && g.isClient) this.burst(s, 2.2, NaN, NaN);
  }

  /** Once per drawn frame: where the swarm is and goes, what lies around it, hits since the last frame. */
  private follow(s: Slot, g: Game, S: number, dt: number) {
    const e = s.e!, x = e.x * S, z = e.y * S, dx = x - s.cx, dz = z - s.cz;
    s.lx = s.cx; s.lz = s.cz; s.cx = x; s.cz = z;
    if (dx * dx + dz * dz > 16) { // teleported (unstuck, co-op correction): the whole heap comes along
      this.window(s, g, S); const y0 = s.cy, y1 = this.floorAt(s, x, z), i0 = s.base * this.D.parent * this.N, i1 = i0 + s.worms * this.N; s.lx = x; s.lz = z; s.cy = y1;
      for (let i = i0; i < i1; i++) { this.px[i] += dx; this.ox[i] += dx; this.rx[i] += dx; this.pz[i] += dz; this.oz[i] += dz; this.rz[i] += dz; this.py[i] += y1 - y0; this.oy[i] += y1 - y0; this.ry[i] += y1 - y0; }
    } else {
      if (this.lost && dt > 0) { // under 20 fps the steps don't cover the whole frame: the heap is carried along for the rest, thrown worms are not
        const N = this.N, b = s.base * this.D.parent; for (let w = b; w < b + s.worms; w++) { const k = this.lost * (1 - this.loose[w]), mx = dx * k, mz = dz * k; for (let i = w * N, i1 = i + N; i < i1; i++) { this.px[i] += mx; this.ox[i] += mx; this.rx[i] += mx; this.pz[i] += mz; this.oz[i] += mz; this.rz[i] += mz; } }
        s.lx += dx * this.lost; s.lz += dz * this.lost;
      }
      if (dt > 0) { const k = 1 - Math.exp(-9 * dt), m = Math.min(1, 12 * dt / (Math.sqrt(dx * dx + dz * dz) + 1e-6)); s.vx += (dx / dt * m - s.vx) * k; s.vz += (dz / dt * m - s.vz) * k; }
    }
    const v = Math.sqrt(s.vx * s.vx + s.vz * s.vz); if (v > 0.4) { s.fx = s.vx / v; s.fz = s.vz / v; } else { s.fx = Math.cos(e.ang); s.fz = Math.sin(e.ang); }
    this.window(s, g, S); s.obT -= dt; if (s.obT <= 0) { s.obT = 0.22 + s.base * 0.004; this.gather(s, g, S); }
    s.cy = this.floorAt(s, x, z);
    s.act = e.el?.frozenT > 0 ? 0 : e.stunT > 0 ? 0.25 : 1 - 0.5 * Math.min(1, e.slowAmt || 0);
    if (s.sc !== s.scTo) { // split children shrink to size while they fly
      const was = s.sc; s.sc = Math.abs(s.scTo - s.sc) < 0.01 ? s.scTo : s.sc + (s.scTo - s.sc) * (1 - Math.exp(-7 * dt));
      const k = s.sc / was, i0 = s.base * this.D.parent * this.N; for (let i = i0, i1 = i0 + s.worms * this.N; i < i1; i++) this.rad[i] *= k;
    }
    if (e.scatterSeq !== s.seq) {
      const hits = Math.min(3, Math.max(1, e.scatterSeq - s.seq)), p = e.scatterPower || 0.8; s.seq = e.scatterSeq;
      if (p >= 1.5) this.burst(s, p, e.scatterFx * S, e.scatterFy * S); else for (let k = 0; k < hits; k++) this.punch(s, p, e.scatterFx * S, e.scatterFy * S);
    }
  }

  // ------------------------------------------------------------------ hits
  private rnd() { return (this.rs = (Math.imul(this.rs, 1664525) + 1013904223) >>> 0) / 4294967296; }
  /** A bullet: only the worms around the point where it goes in are thrown, away from the shooter. */
  private punch(s: Slot, power: number, fx: number, fz: number) {
    const N = this.N, b0 = s.base * this.D.parent, sc = s.sc, has = fx === fx && fz === fz; let dx = s.cx - fx, dz = s.cz - fz; const L = Math.hypot(dx, dz);
    if (!has || L < 0.3) { const a = this.rnd() * 6.2832; dx = Math.cos(a); dz = Math.sin(a); } else { dx /= L; dz /= L; }
    // the shot comes in somewhere across the near face of the heap; find the outermost point along that line
    const side = (this.rnd() + this.rnd() - 1) * 0.6 * sc, up = s.cy + (0.18 + this.rnd() * 0.38) * sc, R = 0.36 * sc; let near = 1e9;
    for (let i = b0 * N, i1 = i + s.worms * N; i < i1; i++) {
      const x = this.px[i] - s.cx, z = this.pz[i] - s.cz, a = x * dx + z * dz, c = -x * dz + z * dx - side, h = this.py[i] - up;
      if (a < near && c * c + h * h < 0.05 * sc * sc) near = a;
    }
    if (near > 1e8) near = -0.7 * sc;
    const ex = s.cx + dx * near - dz * side, ez = s.cz + dz * near + dx * side, k0 = STEP * (has ? 1 : 0.45) * power / 0.72;
    for (let w = 0; w < s.worms; w++) {
      let top = 0; const i0 = (b0 + w) * N;
      for (let j = 0; j < N; j++) {
        const i = i0 + j, x = this.px[i] - ex, y = this.py[i] - up, z = this.pz[i] - ez, q = Math.exp(-(x * x + y * y + z * z) / (R * R)); if (q < 0.03) continue;
        if (q > top) top = q; const l = Math.sqrt(x * x + z * z) + 0.05;
        this.ox[i] -= (dx * 6.5 + x / l * 7) * q * k0; this.oz[i] -= (dz * 6.5 + z / l * 7) * q * k0; this.oy[i] -= (6.6 + y * 7) * q * k0;
      }
      if (top > 0.12) { const m = b0 + w; this.loose[m] = Math.max(this.loose[m], Math.min(1, top * 1.25)); this.hot[m] = Math.max(this.hot[m], top); }
    }
  }
  /** An explosion or the split: every worm flies out in an arc, tumbling. */
  private burst(s: Slot, power: number, fx: number, fz: number) {
    const N = this.N, b0 = s.base * this.D.parent, has = fx === fx && fz === fz, k = Math.min(1.25, power / 1.85); let dx = has ? s.cx - fx : 0, dz = has ? s.cz - fz : 0; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const near = has && L < 1.6, x0 = near ? fx : s.cx - (has ? dx * 0.35 : 0), z0 = near ? fz : s.cz - (has ? dz * 0.35 : 0), push = has ? (near ? 0.6 : 1.3) : 0;
    s.blast++;
    for (let w = 0; w < s.worms; w++) {
      const i0 = (b0 + w) * N, m = i0 + (N >> 1), q = (b0 + w) * 8, x = this.px[m] - x0, z = this.pz[m] - z0, d = Math.hypot(x, z), a = d > 0.12 ? Math.atan2(z, x) + (this.rnd() - 0.5) * 0.7 : this.seed[q] + this.rnd();
      const out = (0.7 + this.rnd() * 3.1) * k, vy = (3 + this.rnd() * 2.6) * k, vx = Math.cos(a) * out + dx * push, vz = Math.sin(a) * out + dz * push, sp = (this.rnd() - 0.5) * 16, st = (this.rnd() - 0.5) * 9;
      for (let j = 0; j < N; j++) { // it spins about its middle: end over end, and around
        const i = i0 + j, rx = this.px[i] - this.px[m], ry = this.py[i] - this.py[m], rz = this.pz[i] - this.pz[m], ex = -Math.sin(a) * sp, ez = Math.cos(a) * sp;
        this.ox[i] = this.px[i] - (vx + st * rz - ez * ry) * STEP; this.oy[i] = this.py[i] - (vy + ez * rx - ex * rz) * STEP; this.oz[i] = this.pz[i] - (vz + ex * ry - st * rx) * STEP; this.on[i] = 0; this.nb[i] = 0;
      }
      this.loose[b0 + w] = 1; this.hot[b0 + w] = 1;
    }
  }

  // ------------------------------------------------------------------ surroundings
  /** Keep the height window around the swarm: new edge cells when it moves, one old row every fourth frame for things that change. */
  private window(s: Slot, g: Game, S: number) {
    const wx = Math.floor(s.cx * HI) - (HN >> 1), wz = Math.floor(s.cz * HI) - (HN >> 1), o = s.base * HN * HN, H = this.hgt, k = HC / S, M = HN - 1;
    if (!s.filled || Math.abs(wx - s.wx) >= HN || Math.abs(wz - s.wz) >= HN) { s.filled = true; for (let z = wz; z < wz + HN; z++) for (let x = wx; x < wx + HN; x++) H[o + (z & M) * HN + (x & M)] = standH(g.map, x * k, z * k); }
    else {
      const x0 = s.wx, z0 = s.wz;
      for (let x = wx; x < wx + HN; x++) if (x < x0 || x >= x0 + HN) for (let z = wz; z < wz + HN; z++) H[o + (z & M) * HN + (x & M)] = standH(g.map, x * k, z * k);
      for (let z = wz; z < wz + HN; z++) if (z < z0 || z >= z0 + HN) for (let x = wx; x < wx + HN; x++) H[o + (z & M) * HN + (x & M)] = standH(g.map, x * k, z * k);
      if ((this.frame + s.base & 3) === 0) { const z = wz + (s.row = (s.row + 1) & M); for (let x = wx; x < wx + HN; x++) H[o + (z & M) * HN + (x & M)] = standH(g.map, x * k, z * k); }
    }
    s.wx = wx; s.wz = wz;
  }
  private put(s: Slot, g: Game, S: number, kind: number, x: number, y: number, ang: number, hx: number, hz: number, h: number, ox = 0, oz = 0, lift = 0) {
    if (s.obN >= OB_MAX || h <= 0) return;
    const c = Math.cos(ang), sn = Math.sin(ang), X = x * S + ox * c - oz * sn, Z = y * S + ox * sn + oz * c, r = OB_R + Math.max(hx, hz); if ((X - s.cx) ** 2 + (Z - s.cz) ** 2 > r * r) return;
    const o = (s.base * OB_MAX + s.obN++) * OB, b = standH(g.map, x, y) + lift, A = this.ob; A[o] = X; A[o + 1] = Z; A[o + 2] = c; A[o + 3] = sn; A[o + 4] = hx; A[o + 5] = hz; A[o + 6] = b; A[o + 7] = b + h; A[o + 8] = kind;
  }
  /** Real solids within reach: barricades, towers, HQ and pads, rocks, logs, crates and road barriers, sandbags, parked vehicles. */
  private gather(s: Slot, g: Game, S: number) {
    s.obN = 0; const far = (OB_R + 4) / S, near = (x: number, y: number) => Math.abs(x * S - s.cx) < far * S && Math.abs(y * S - s.cz) < far * S;
    for (let i = 0; i < g.towers.length; i++) {
      const t = g.towers[i]; if (!t.alive || !near(t.x, t.y)) continue; const id = t.data.id;
      if (id === 'stone_wall') { const h = WALL_H[t.tier] ?? 0.9; this.put(s, g, S, 0, t.x, t.y, 0, 1.1, 0.16, h, 0, 0.8); this.put(s, g, S, 0, t.x, t.y, 0, 1.1, 0.16, h, 0, -0.8); this.put(s, g, S, 0, t.x, t.y, 0, 0.16, 0.96, h, 0.95, 0); this.put(s, g, S, 0, t.x, t.y, 0, 0.16, 0.96, h, -0.95, 0); this.put(s, g, S, 0, t.x, t.y, 0, 0.8, 0.65, h - 0.3); } // the pit inside is only knee deep to worms: it fills up
      else { const r = TOWER_SOLID_M[id] ?? SOLID_M.tower; this.put(s, g, S, 1, t.x, t.y, 0, r, r, TOWER_TOP[id] ?? (r < 0.5 ? 1.45 : 1.7)); }
    }
    const bl = g.buildings; if (bl) for (let i = 0; i < bl.length; i++) { const b = bl[i]; if (b.alive && near(b.x, b.y)) { const post = b.isHQ && !!g.overrun, h = post ? SOLID_M.hqHalf : b.isHQ ? 3.35 : 2.6; this.put(s, g, S, 0, b.x, b.y, 0, h, h, post ? 4 : b.isHQ ? 3.5 : 3.25); } } // the block itself (buildings3d.ts), not the slab it stands on
    const ro = g.obstacles; if (ro) for (let i = 0; i < ro.length; i++) { const o = ro[i]; if (!o.alive || !near(o.x, o.y)) continue; if (o.kind === 'rock') this.put(s, g, S, 2, o.x, o.y, 0, SOLID_M.rock, SOLID_M.rock, 1.4); else this.put(s, g, S, 0, o.x, o.y, o.ang, 0.24, 1.1, 0.5); }
    const pr = g.props; if (pr) for (let i = 0; i < pr.length; i++) {
      const p = pr[i]; if (p.gone || !near(p.x, p.y)) continue; const a = -(0.25 + (p.flip ? Math.PI : 0));
      if (p.kind === 'supply') { this.put(s, g, S, 0, p.x, p.y, a, 1.16, 0.55, 0.72, -0.05, -0.34); this.put(s, g, S, 1, p.x, p.y, a, 0.3, 0.3, 0.9, 1.45, 0.55); this.put(s, g, S, 1, p.x, p.y, a, 0.3, 0.3, 0.9, -1.35, 0.8); }
      else if (p.kind === 'barrier') this.put(s, g, S, 0, p.x, p.y, a, 2.05, 0.3, 0.85);
      else if (p.kind === 'fuel') this.put(s, g, S, 0, p.x, p.y, a, 0.92, 0.92, 0.9);
      else if (p.kind === 'sandbags') { this.put(s, g, S, 0, p.x, p.y, a, 1.35, 0.4, 0.9, 0, -0.95); this.put(s, g, S, 0, p.x, p.y, a - Math.PI / 2.5, 1.2, 0.4, 0.9, 0.15, 1.2); this.put(s, g, S, 0, p.x, p.y, a + Math.PI / 2.5, 1.2, 0.4, 0.9, -0.15, 1.2); }
    }
    const ba = g.barriers; if (ba) for (let i = 0; i < ba.length; i++) { const b = ba[i]; if (b.alive && near(b.x, b.y)) this.put(s, g, S, 2, b.x, b.y, 0, 0.6, 0.6, 1.1); }
    const pk = g.parked; if (pk) for (let i = 0; i < pk.length; i++) { const p = pk[i]; if (!near(p.x, p.y)) continue; const f = PARKED_FOOT[p.kind] ?? PARKED_FOOT.warthog; this.put(s, g, S, 0, p.x, p.y, p.ang, f[0], f[1], p.kind === 'scorpion' ? 2 : 1.25); }
  }
  private hAt(s: Slot, x: number, z: number) {
    const M = HN - 1, o = s.base * HN * HN, H = this.hgt, fx = Math.min(s.wx + HN - 1.001, Math.max(s.wx, x * HI)), fz = Math.min(s.wz + HN - 1.001, Math.max(s.wz, z * HI)), i = Math.floor(fx), k = Math.floor(fz), u = fx - i, v = fz - k;
    const a = o + (k & M) * HN, b = o + ((k + 1) & M) * HN, i0 = i & M, i1 = (i + 1) & M; return (H[a + i0] * (1 - u) + H[a + i1] * u) * (1 - v) + (H[b + i0] * (1 - u) + H[b + i1] * u) * v;
  }
  /** Surface height, tops of the solids included. */
  private floorAt(s: Slot, x: number, z: number) {
    let h = this.hAt(s, x, z); const A = this.ob;
    for (let q = 0, o = s.base * OB_MAX * OB; q < s.obN; q++, o += OB) { const dx = x - A[o], dz = z - A[o + 1], lx = dx * A[o + 2] + dz * A[o + 3], lz = -dx * A[o + 3] + dz * A[o + 2]; if (A[o + 8] ? dx * dx + dz * dz < A[o + 4] ** 2 : Math.abs(lx) < A[o + 4] && Math.abs(lz) < A[o + 5]) h = Math.max(h, A[o + 7]); }
    return h;
  }

  // ------------------------------------------------------------------ one 1/60 s step
  private step(f: number) {
    const slots = this.slots; this.steps++;
    for (let i = 0; i < SLOTS; i++) if (slots[i].e) this.integrate(slots[i], f);
    for (let i = 0; i < SLOTS; i++) if (slots[i].e) this.chains(slots[i]);
    this.collide();
    for (let i = 0; i < SLOTS; i++) if (slots[i].e) this.ground(slots[i]);
  }

  private integrate(s: Slot, f: number) {
    const { px, py, pz, ox, oy, oz, rx, ry, rz, rest, fl, nx, ny, nz, lip, on, nb, cover, ao, seed, loose, hot, N, D } = this, h = STEP, h2 = h * h, inv = 60, sc = s.sc;
    const cx = s.lx + (s.cx - s.lx) * f, cz = s.lz + (s.cz - s.lz) * f, act = s.act, vX = s.vx, vZ = s.vz, sp = Math.min(1, Math.sqrt(vX * vX + vZ * vZ) / 2.5), RS = W.pullR * sc, K = W.pull / sc, H0 = 0.6 * sc;
    const t = s.t += h * act, wt = t * W.waveHz * 6.2832, wk = W.waveLen * 6.2832 / (N - 1);
    for (let w = 0, m = s.base * D.parent; w < s.worms; w++, m++) {
      const q8 = m * 8, i0 = m * N, ph = seed[q8], orb = seed[q8 + 2], bias = seed[q8 + 3], L = D.seg * sc * seed[q8 + 4], iL = 1 / L, lo = loose[m], hold = (1 - lo) * (1 - lo);
      // the few worms at either end of `bias` run ahead of the heap / trail behind it while it travels
      const off = (bias * 0.22 + bias * bias * bias * 0.5) * sp * sc, gx = cx + s.fx * off, gz = cz + s.fz * off;
      const wa = ph + t * orb * 0.9 + Math.sin(t * 1.3 + ph * 3) * 1.1, rear = Math.sin(t * 0.8 * orb + ph * 5) > 0.62 - Math.max(0, bias) * sp * 0.5 ? 1 : 0;
      let pvx = 0, pvy = 0, pvz = 0, ground = 0;
      for (let j = 0; j < N; j++) {
        const i = i0 + j, x = px[i], y = py[i], z = pz[i]; let vx = (x - ox[i]) * inv, vy = (y - oy[i]) * inv, vz = (z - oz[i]) * inv;
        const dx = x - gx, dz = z - gz, d = Math.sqrt(dx * dx + dz * dz) + 1e-5, q = Math.min(1.6, Math.max(0, (y - fl[i]) / H0)), touch = on[i] | (nb[i] ? 1 : 0); if (on[i]) ground++;
        const pull = hold * K * (j < 2 ? 0.55 : 1) * (d < RS ? 1 : (RS + (d - RS) * 0.55 + (d > 2.6 ? (d - 2.6) * 1.6 : 0)) / d), roll = W.roll0 + W.roll1 * Math.min(1, q), c = touch ? W.drag * hold + 0.5 : 0.2;
        const ch = hold * touch * act * W.churn * (q - 0.38) / d, sw = hold * touch * act * W.swirl * (orb > 0 ? 1 : -1) / d;
        let ax = -dx * pull + (vX * roll - vx) * c + dx * ch - dz * sw, az = -dz * pull + (vZ * roll - vz) * c + dz * ch + dx * sw, ay = -W.grav;
        // heading of this point: the head looks where it wants to go, the rest follow the point in front of them
        let tx: number, tz: number;
        if (j === 0) {
          const back = d > 0.8 * sc ? 1.2 : -0.25; tx = Math.cos(wa) - dx / d * back + s.fx * sp * 0.9; tz = Math.sin(wa) - dz / d * back + s.fz * sp * 0.9; const l = 1 / (Math.sqrt(tx * tx + tz * tz) + 0.3); tx *= l; tz *= l;
          if (touch) { ax += tx * W.head * act; az += tz * W.head * act; if (rear && q < 1.5) ay += (W.grav + 5) * act; }
        } else {
          tx = (px[i - 1] - x) * iL; tz = (pz[i - 1] - z) * iL;
          if (touch) { ax += tx * W.drive * act; az += tz * W.drive * act; ay += (py[i - 1] - y) * iL * W.drive * act; if (j === 1 && rear && q < 1.3) ay += W.grav * 0.75 * act; }
        }
        // the wave: sideways swing + a squeeze running head to tail
        const wv = Math.sin(wt - j * wk + ph), sw2 = touch ? W.wave * (0.5 + 0.5 * hold) * act * wv : 0; ax -= tz * sw2; az += tx * sw2; rest[i] = L * (1 + W.squeeze * act * wv);
        // on a face: whatever pushes into it goes along it, up
        const Ny = ny[i], Nx = nx[i], Nz = nz[i];
        if (on[i] && Ny < W.steep) {
          const an = ax * Nx + az * Nz;
          if (an < 0) {
            ax = (ax - an * Nx) * 0.5; az = (az - an * Nz) * 0.5; // half the pull sideways: the heap spreads along the wall instead of queueing up one spot
            if (an < -1.2 && lo < 0.9) { const up = Math.min(W.climbMax, W.climb * act + Math.max(0, d - 0.9) * 1.6 + Math.max(0, s.cy - y - 1.5) * 2.2, Math.sqrt(24 * Math.max(0, lip[i] - y)) + 0.7); ay = (up - vy) * 14; ax -= Nx * 3; az -= Nz * 3; }
          }
        }
        // neighbours share speed along the body: bends stay round, no whipping
        if (j) { vx += (pvx - vx) * 0.07; vy += (pvy - vy) * 0.07; vz += (pvz - vz) * 0.07; }
        pvx = vx; pvy = vy; pvz = vz;
        const v2 = vx * vx + vy * vy + vz * vz; if (v2 > 196) { const k = 14 / Math.sqrt(v2); vx *= k; vy *= k; vz *= k; }
        rx[i] = ox[i] = x; ry[i] = oy[i] = y; rz[i] = oz[i] = z;
        px[i] = x + vx * h + ax * h2; py[i] = y + vy * h + ay * h2; pz[i] = z + vz * h + az * h2;
        ao[i] += (1 / (1 + cover[i] * 0.42) - ao[i]) * 0.14; on[i] = nb[i] = cover[i] = 0;
      }
      if (lo > 0) loose[m] = Math.max(0, lo - h / (ground ? W.regroup : 3)); if (hot[m] > 0) hot[m] = Math.max(0, hot[m] - h * 5);
    }
  }

  /** Distance constraints along each body, and a floor on how sharply it can fold. */
  private chains(s: Slot) {
    const { px, py, pz, rest, N, D } = this, i0 = s.base * D.parent * N, i1 = i0 + s.worms * N, fold = (D.seg * s.sc * 1.72) ** 2;
    for (let it = 0; it < D.iters; it++) for (let b = i0; b < i1; b += N) {
      for (let a = b, e = b + N - 1; a < e; a++) {
        const c = a + 1, dx = px[c] - px[a], dy = py[c] - py[a], dz = pz[c] - pz[a], d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, k = (d - rest[c]) / d * 0.5, x = dx * k, y = dy * k, z = dz * k;
        px[a] += x; py[a] += y; pz[a] += z; px[c] -= x; py[c] -= y; pz[c] -= z;
      }
      if (it === 0) for (let a = b, e = b + N - 2; a < e; a++) {
        const c = a + 2, dx = px[c] - px[a], dy = py[c] - py[a], dz = pz[c] - pz[a], d2 = dx * dx + dy * dy + dz * dz; if (d2 >= fold) continue;
        const k = (Math.sqrt(fold / (d2 + 1e-6)) - 1) * 0.22, x = dx * k, y = dy * k, z = dz * k; px[a] -= x; py[a] -= y; pz[a] -= z; px[c] += x; py[c] += y; pz[c] += z;
      }
    }
  }

  /** Hitman-style spatial hash: every point is filed in a linked list per cell (cellHead / nextNode), then meets the rest of its own cell and
   *  the 13 cells on one side of it, so each close pair is met once. All swarms share the grid: two heaps flow over each other too. */
  private collide() {
    const { px, py, pz, ox, oy, oz, rad, nb, cover, cellHead, nextNode, key, N, D, slots } = this, inv = this.cellInv, per = D.parent * N, far = this.reach * this.reach, B = W.calm, V = W.visc, st = 0.5 * W.stiff, gap = W.gap; cellHead.fill(-1);
    for (let q = 0; q < SLOTS; q++) {
      const s = slots[q]; if (!s.e) continue;
      for (let i = q * per, i1 = i + s.worms * N; i < i1; i++) { const h = (Math.floor(px[i] * inv) + Math.floor(pz[i] * inv) * HZ + Math.floor(py[i] * inv) * HY) & G_MASK; key[i] = h; nextNode[i] = cellHead[h]; cellHead[h] = i; }
    }
    for (let q = 0; q < SLOTS; q++) {
      const s = slots[q]; if (!s.e) continue;
      for (let i = q * per, i1 = i + s.worms * N; i < i1; i++) {
        const ri = rad[i], w = (i / N) | 0, h = key[i]; let xi = px[i], yi = py[i], zi = pz[i], k = nextNode[i], c = 0;
        for (;;) {
          while (k >= 0) {
            const o = k; k = nextNode[k];
            const x = xi - px[o], y = yi - py[o], z = zi - pz[o], d2 = x * x + y * y + z * z; if (d2 >= far) continue;
            const R = (ri + rad[o]) * gap; if (d2 >= R * R) continue;
            if (o - i < 3 && i - o < 3 && ((o / N) | 0) === w) continue; // the same body: its neighbours belong close
            nb[i]++; nb[o]++; if (y > 0.035) cover[o]++; else if (y < -0.035) cover[i]++;
            const d = Math.sqrt(d2) + 1e-5, f = (R - d) / d * st, X = x * f, Y = y * f, Z = z * f;
            const ux = (xi - ox[i] - px[o] + ox[o]) * V, uy = (yi - oy[i] - py[o] + oy[o]) * V, uz = (zi - oz[i] - pz[o] + oz[o]) * V;
            xi += X; yi += Y; zi += Z; px[o] -= X; py[o] -= Y; pz[o] -= Z;
            ox[i] += X * B + ux; oy[i] += Y * B + uy; oz[i] += Z * B + uz; ox[o] -= X * B + ux; oy[o] -= Y * B + uy; oz[o] -= Z * B + uz;
          }
          if (c === 13) break; k = cellHead[(h + SIDE[c++]) & G_MASK];
        }
        px[i] = xi; py[i] = yi; pz[i] = zi;
      }
    }
  }

  /** Terrain and solids, last, so nothing is ever drawn inside them: push out along the surface normal, bounce or grip. */
  private ground(s: Slot) {
    const { px, py, pz, ox, oy, oz, rad, fl, nx, ny, nz, lip, on, loose, hgt, ob, N, D } = this, M = HN - 1, o = s.base * HN * HN, x0 = s.wx, x1 = s.wx + HN - 1.001, z0 = s.wz, z1 = s.wz + HN - 1.001, oa = s.base * OB_MAX * OB, oe = oa + s.obN * OB;
    for (let w = 0, m = s.base * D.parent; w < s.worms; w++, m++) {
      const free = loose[m] > 0.35, e = free ? W.bounce : 0, mu = free ? W.crawlFric : 0.05;
      for (let i = m * N, i1 = i + N; i < i1; i++) {
        const r = rad[i]; let x = px[i], y = py[i], z = pz[i], Nx = 0, Ny = 0, Nz = 0, hit = 0, face = 0;
        let fx = x * HI, fz = z * HI; fx = fx < x0 ? x0 : fx > x1 ? x1 : fx; fz = fz < z0 ? z0 : fz > z1 ? z1 : fz;
        const ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz, a = o + (iz & M) * HN, b = o + ((iz + 1) & M) * HN, i0 = ix & M, j0 = (ix + 1) & M, A = hgt[a + i0], B = hgt[a + j0], C = hgt[b + i0], E = hgt[b + j0];
        const h0 = A + (B - A) * u, h1 = C + (E - C) * u; let H = h0 + (h1 - h0) * v;
        const sx = ((B - A) * (1 - v) + (E - C) * v) * HI, sz = (h1 - h0) * HI, g2 = sx * sx + sz * sz, gap = y - H;
        if (gap < r || (g2 > 0.2 && gap * gap < r * r * (1 + g2))) {
          const k = 1 / Math.sqrt(1 + g2), pen = r - gap * k;
          if (pen > 0) { Nx = -sx * k; Ny = k; Nz = -sz * k; hit = 1; x += Nx * pen; y += Ny * pen; z += Nz * pen; if (g2 > 0.5) { const H2 = this.hAt(s, x, z); if (y < H2) y = H2; H = H2; if (k < W.steep) face = this.hAt(s, x - Nx * 0.65, z - Nz * 0.65); } }
        }
        for (let q = oa; q < oe; q += OB) {
          const top = ob[q + 7]; if (y > top + r || y < ob[q + 6] - 1) continue; const dx = x - ob[q], dz = z - ob[q + 1], hx = ob[q + 4], kind = ob[q + 8];
          if (kind === 0) {
            const c = ob[q + 2], n = ob[q + 3], lx = dx * c + dz * n, lz = -dx * n + dz * c, qx = Math.abs(lx) - hx, qz = Math.abs(lz) - ob[q + 5]; if (qx > r || qz > r) continue;
            const side = r - Math.max(qx, qz), up = top + r - y; if (Math.max(qx, qz) < 0 && top > H) H = top;
            if (up < side + 0.02) { if (up > 0) { y += up; Nx = 0; Ny = 1; Nz = 0; hit = 1; } } // over the edge: stand on top
            else { face = top; let ex = 0, ez = 0; if (qx > qz) ex = lx < 0 ? -1 : 1; else ez = lz < 0 ? -1 : 1; Nx = ex * c - ez * n; Nz = ex * n + ez * c; Ny = 0; hit = 1; x += Nx * side; z += Nz * side; }
          } else {
            const d2 = dx * dx + dz * dz, R = hx + r; if (d2 > R * R) continue; const d = Math.sqrt(d2) + 1e-5;
            if (kind === 1) { const side = R - d, up = top + r - y; if (d < hx && top > H) H = top; if (up < side + 0.02) { if (up > 0) { y += up; Nx = 0; Ny = 1; Nz = 0; hit = 1; } } else { face = top; Nx = dx / d; Nz = dz / d; Ny = 0; hit = 1; x += Nx * side; z += Nz * side; } }
            else { // a boulder: half an ellipsoid
              const hh = top - ob[q + 6], ey = y - ob[q + 6], ix2 = 1 / (R * R), iy2 = 1 / ((hh + r) * (hh + r)), e2 = d2 * ix2 + ey * ey * iy2; if (e2 >= 1) continue;
              let gx = dx * ix2, gy = Math.max(0, ey) * iy2 + 1e-4, gz = dz * ix2; const gl = Math.sqrt(gx * gx + gy * gy + gz * gz), pen = (1 - e2) / (2 * gl); gx /= gl; gy /= gl; gz /= gl; x += gx * pen; y += gy * pen; z += gz * pen; Nx = gx; Ny = gy; Nz = gz; hit = 1; face = top;
            }
          }
        }
        fl[i] = H; if (!hit) continue;
        // speed without the push: no way into the surface (thrown worms bounce), a little grip along it
        let vx = px[i] - ox[i], vy = py[i] - oy[i], vz = pz[i] - oz[i]; const vn = vx * Nx + vy * Ny + vz * Nz, k = vn < 0 ? vn * (1 + (vn < -0.02 ? e : 0)) : 0, g = 1 - mu;
        vx = (vx - Nx * k) * g; vy = (vy - Ny * k) * (Ny < W.steep ? 1 : g); vz = (vz - Nz * k) * g;
        px[i] = x; py[i] = y; pz[i] = z; ox[i] = x - vx; oy[i] = y - vy; oz[i] = z - vz; on[i] = 1; nx[i] = Nx; ny[i] = Ny; nz[i] = Nz; lip[i] = face;
      }
    }
  }

  // ------------------------------------------------------------------ drawing
  private emit(s: Slot, al: number, tn: number | null) {
    const { px, py, pz, rx, ry, rz, rad, rest, ao, seed, hot, aM, aC, aB, N, D } = this, e = s.e!, flash = e.hitFlash > 0 ? Math.min(1, e.hitFlash * 9) * 0.12 : 0; let k = this.inst;
    let tr = 0, tg = 0, tb = 0; if (tn != null) { this.tint.setHex(tn); tr = this.tint.r; tg = this.tint.g; tb = this.tint.b; }
    const RQ = 127 / R_MAX, L0 = D.seg * s.sc;
    for (let w = 0, m = s.base * D.parent; w < s.worms; w++, m++) {
      if (k + N - 1 > this.cap) break;
      const q = m * 8, i0 = m * N; let r = seed[q + 5], g = seed[q + 6], b = seed[q + 7];
      if (tn != null) { r += (tr - r) * 0.55; g += (tg - g) * 0.55; b += (tb - b) * 0.55; }
      const ht = Math.min(0.4, flash + hot[m] * 0.24); if (ht > 0) { r += (0.9 - r) * ht; g += (0.07 - g) * ht; b += (0.06 - b) * ht; }
      // point j-1, j, j+1 slide along the body; T = tangent there, S = side vector carried along without twist
      let ax = 0, ay = 0, az = 0, bx = rx[i0] + (px[i0] - rx[i0]) * al, by = ry[i0] + (py[i0] - ry[i0]) * al, bz = rz[i0] + (pz[i0] - rz[i0]) * al, Sx = 0, Sy = 0, Sz = 0, Tx0 = 0, Ty0 = 0, Tz0 = 0, Sx0 = 0, Sy0 = 0, Sz0 = 0, r0 = 0, o0 = 0;
      const lenK = L0 * seed[q + 4];
      for (let j = 0; j < N; j++) {
        const i = i0 + j, n = i + 1; let cx = bx, cy = by, cz = bz; if (j < N - 1) { cx = rx[n] + (px[n] - rx[n]) * al; cy = ry[n] + (py[n] - ry[n]) * al; cz = rz[n] + (pz[n] - rz[n]) * al; }
        const lx = j ? ax : bx, ly = j ? ay : by, lz = j ? az : bz; let Tx = cx - lx, Ty = cy - ly, Tz = cz - lz; const tl = 1 / (Math.sqrt(Tx * Tx + Ty * Ty + Tz * Tz) + 1e-6); Tx *= tl; Ty *= tl; Tz *= tl;
        if (j === 0) { if (Math.abs(Ty) < 0.9) { Sx = -Tz; Sy = 0; Sz = Tx; } else { Sx = 0; Sy = -Tz; Sz = Ty; } }
        const sd = Sx * Tx + Sy * Ty + Sz * Tz; Sx -= Tx * sd; Sy -= Ty * sd; Sz -= Tz * sd; const sl = 1 / (Math.sqrt(Sx * Sx + Sy * Sy + Sz * Sz) + 1e-6); Sx *= sl; Sy *= sl; Sz *= sl;
        const R = rad[i] * (1.5 - 0.5 * rest[i] / lenK), O = ao[i]; // squeezed parts are shorter and fatter
        if (j) {
          const dx = bx - ax, dy = by - ay, dz = bz - az, il = 1 / (Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6), Dx = dx * il, Dy = dy * il, Dz = dz * il, p = Sx0 * Dx + Sy0 * Dy + Sz0 * Dz, rm = (r0 + R) * 0.5;
          let Xx = Sx0 - Dx * p, Xy = Sy0 - Dy * p, Xz = Sz0 - Dz * p; const xl = rm / (Math.sqrt(Xx * Xx + Xy * Xy + Xz * Xz) + 1e-6); Xx *= xl; Xy *= xl; Xz *= xl;
          const M = k * 16, C = k * 3, Q = k * 16;
          aM[M] = Xx; aM[M + 1] = Xy; aM[M + 2] = Xz; aM[M + 3] = 0; aM[M + 4] = dx; aM[M + 5] = dy; aM[M + 6] = dz; aM[M + 7] = 0;
          aM[M + 8] = Xy * Dz - Xz * Dy; aM[M + 9] = Xz * Dx - Xx * Dz; aM[M + 10] = Xx * Dy - Xy * Dx; aM[M + 11] = 0; aM[M + 12] = (ax + bx) * 0.5; aM[M + 13] = (ay + by) * 0.5; aM[M + 14] = (az + bz) * 0.5; aM[M + 15] = 1;
          const kc = j === 1 ? 0.78 : j === 3 ? 1.16 : 1; aC[C] = r * kc; aC[C + 1] = g * kc; aC[C + 2] = b * kc; // dark head, a paler band behind it; the steps fall in a ring groove
          aB[Q] = Tx0 * 127; aB[Q + 1] = Ty0 * 127; aB[Q + 2] = Tz0 * 127; aB[Q + 3] = (j === 1 ? -1 : 1) * Math.min(127, r0 * RQ); aB[Q + 4] = Tx * 127; aB[Q + 5] = Ty * 127; aB[Q + 6] = Tz * 127; aB[Q + 7] = (j === N - 1 ? -1 : 1) * Math.min(127, R * RQ);
          aB[Q + 8] = Sx0 * 127; aB[Q + 9] = Sy0 * 127; aB[Q + 10] = Sz0 * 127; aB[Q + 11] = o0 * 127; aB[Q + 12] = Sx * 127; aB[Q + 13] = Sy * 127; aB[Q + 14] = Sz * 127; aB[Q + 15] = O * 127;
          k++;
        }
        Tx0 = Tx; Ty0 = Ty; Tz0 = Tz; Sx0 = Sx; Sy0 = Sy; Sz0 = Sz; r0 = R; o0 = O; ax = bx; ay = by; az = bz; bx = cx; by = cy; bz = cz;
      }
    }
    this.inst = k;
  }
  /** Send only the live part of the buffers; the range objects are reused. */
  private upload() {
    const n = this.inst, m = this.mesh; m.count = n; m.visible = n > 0; if (!n) return;
    send(m.instanceMatrix, this.rM, n * 16); send(m.instanceColor!, this.rC, n * 3); send(this.bend, this.rB, n * 16);
  }

  /** Measured state of every heap (tests, debug). `overlap` = share of touching pairs of different worms closer than 70% of their thickness. */
  stats(): WormStats {
    const { px, py, pz, ox, oz, oy, rad, fl, loose, N, D } = this, out: WormStats['swarms'] = [];
    for (const s of this.slots) if (s.e) {
      const i0 = s.base * D.parent * N, n = s.worms * N; let top = -1e9, sum = 0, far = 0, onTop = 0, pairs = 0, deep = 0, minGap = 9, below = 0, sp = 0, bad = 0, lo = 0, ov = 0;
      for (let a = i0; a < i0 + n; a++) {
        if (!(px[a] + py[a] + pz[a] < 1e9 && px[a] + py[a] + pz[a] > -1e9)) bad++;
        const d = Math.hypot(px[a] - s.cx, pz[a] - s.cz), H = this.hAt(s, px[a], pz[a]); sum += d; far = Math.max(far, d); if (d < 1.4) top = Math.max(top, py[a] + rad[a] - fl[a]); if (fl[a] > H + 0.25 && py[a] >= fl[a]) onTop++; below = Math.max(below, H - py[a]); sp += Math.hypot(px[a] - ox[a], py[a] - oy[a], pz[a] - oz[a]) * 60;
        for (let b = i0; b < a; b++) { if (Math.floor(a / N) === Math.floor(b / N)) continue; const R = rad[a] + rad[b], g2 = ((px[a] - px[b]) ** 2 + (py[a] - py[b]) ** 2 + (pz[a] - pz[b]) ** 2) / (R * R); if (g2 > 1 && g2 >= minGap * minGap) continue; const g = Math.sqrt(g2); if (g < minGap) minGap = g; if (g < 1) { pairs++; if (g < 0.7) ov++; if (g < 0.45) deep++; } }
      }
      for (let w = 0; w < s.worms; w++) lo += loose[s.base * D.parent + w];
      out.push({ uid: s.e.uid, worms: s.worms, scale: s.sc, height: Math.max(0, top), radius: sum / n, spread: far, onTop: onTop / n, pairs, overlap: ov / Math.max(1, pairs), deep: deep / Math.max(1, pairs), minGap, below, loose: lo / s.worms, speed: sp / n, bad });
    }
    let meshes = 0; this.scene.traverse((o) => { if (o.name === 'worm-swarm') meshes++; });
    return { nodes: N, segs: N - 1, meshes, instances: this.inst, cap: this.cap, tris: this.inst * this.geo.index!.count / 3, steps: this.steps, swarms: out };
  }

  dispose() {
    this.scene.remove(this.mesh); this.mesh.dispose(); this.geo.dispose(); this.mat.dispose(); this.depth.dispose(); this.of.clear();
    for (const s of this.slots) s.e = null;
  }
}

type Range = { start: number; count: number };
function send(a: THREE.BufferAttribute | THREE.InterleavedBuffer, r: Range, c: number) { r.start = 0; r.count = c; a.updateRanges.length = 0; a.updateRanges.push(r); a.needsUpdate = true; }

/** Body thickness from head (0) to tail (1): a narrow head, a full middle, a long thin tail. */
function girth(t: number) { return t < 0.45 ? 0.62 + 0.38 * Math.sin((t / 0.45) * Math.PI / 2) : 1 - 0.62 * ((t - 0.45) / 0.55) ** 1.7; }

/** One body segment: rings of `sides` points at the given heights, open ended, radius 1, from y = -0.5 to 0.5. */
function segmentGeo(sides: number, rows: number[]) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], n = sides + 1;
  for (const t of rows) for (let i = 0; i <= sides; i++) { const a = (i % sides) / sides * Math.PI * 2; pos.push(Math.cos(a), t - 0.5, Math.sin(a)); nor.push(Math.cos(a), 0, Math.sin(a)); }
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < sides; i++) { const a = r * n + i, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

/** Bend a segment between its two points: a Hermite curve through the shared tangents, the ring turned with the shared side
 *  vectors, radius from end to end, and a rounded nose / tail tip where the radius attribute is negative. */
const BEND = /* glsl */`
  vec3 wD = instanceMatrix[1].xyz, wA = normalize(aT0.xyz), wB = normalize(aT1.xyz); float wt = position.y + 0.5, wL = length(wD), w2 = wt * wt, w3 = w2 * wt;
  vec3 wP = instanceMatrix[3].xyz - 0.5 * wD + (w3 - 2.0 * w2 + wt) * wL * wA + (3.0 * w2 - 2.0 * w3) * wD + (w3 - w2) * wL * wB;
  vec3 wT = normalize((3.0 * w2 - 4.0 * wt + 1.0) * wL * wA + 6.0 * (wt - w2) * wD + (3.0 * w2 - 2.0 * wt) * wL * wB);
  vec3 wS = mix(aS0.xyz, aS1.xyz, wt); wS = normalize(wS - wT * dot(wS, wT));
  float r0 = abs(aT0.w) * ${R_MAX.toFixed(3)}, r1 = abs(aT1.w) * ${R_MAX.toFixed(3)}, wR = mix(r0, r1, wt), wCap = 0.0;
  if (aT0.w < 0.0) wCap = -(1.0 - min(1.0, wt / 0.4)); else if (aT1.w < 0.0) wCap = 1.0 - min(1.0, (1.0 - wt) / 0.4);
  float wK = sqrt(max(0.0, 1.0 - wCap * wCap)); vec3 wO = normal.x * wS + normal.z * cross(wS, wT);`;
function bendVertex(m: THREE.Material, depth: boolean) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    // the instance matrix is still a true capsule transform (any other shader draws a straight body); here it only carries the chord
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#undef USE_INSTANCING\n#include <common>\nattribute vec4 aT0, aT1, aS0, aS1;${depth ? '' : '\nvarying vec3 vWorm; varying vec3 vWormT; varying vec2 vWormO;'}`);
    if (depth) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `${BEND}\n vec3 transformed = wP + wO * wR * wK;`);
    else sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `${BEND}\n vec3 objectNormal = normalize(wO * max(wK, 0.02) + wT * (wCap - (r1 - r0) / wL * wK));\n vWorm = vec3(wt, mix(aS0.w, aS1.w, wt), wCap); vWormT = normalMatrix * wT; vWormO = position.xz;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = wP + wO * wR * wK;');
  };
}

/** Wet raw flesh: low roughness under a clear film of slime, fine rings around the body, darker where other worms lie on top. */
function wormMaterial(low: boolean): THREE.MeshStandardMaterial {
  const m = low ? new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0 }) : new THREE.MeshPhysicalMaterial({ roughness: 0.38, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.2, specularIntensity: 0.8 });
  bendVertex(m, false); const bent = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    bent.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorm; varying vec3 vWormT; varying vec2 vWormO;')
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float wPh = vWorm.x * ${(6.2832 * 4).toFixed(4)}, wFade = clamp(1.3 - fwidth(wPh) * 0.55, 0.0, 1.0), wGr = 0.5 + 0.5 * cos(wPh);
        diffuseColor.rgb *= 1.0 - 0.42 * wGr * wGr * wFade;
        { // t266: the great ones' hide, small: a dark saddle on every ring of its back, a raw paler belly
          float wBk = smoothstep(0.1, 0.62, vWormO.x + 0.12 * sin(vWormO.y * 9.0 + floor(wPh / 6.2832) * 2.4)), wBe = smoothstep(0.25, 0.95, -vWormO.x);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.34, 0.30, 0.42), wBk * (1.0 - 0.75 * wGr * wFade)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.1 + vec3(0.022, 0.012, 0.006), wBe); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + normalize(vWormT) * sin(wPh) * 0.2 * wFade);')
      .replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
        { float wAo = vWorm.y; 
          reflectedLight.indirectDiffuse *= wAo; reflectedLight.directDiffuse *= mix(0.4, 1.0, wAo); reflectedLight.indirectSpecular *= wAo * wAo; reflectedLight.directSpecular *= mix(0.35, 1.0, wAo);
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= wAo * wAo; clearcoatSpecularDirect *= mix(0.35, 1.0, wAo);
          #endif
          #if NUM_HEMI_LIGHTS > 0
            // no sky to mirror on low quality, a nearly black one in Hive Rounds: the film reflects the hemisphere light too, so it stays wet and never outshines the scene
            // and blue night light would turn red hide black: a share that counts brightness alone and levels off, so it shows at night and hardly by day
            reflectedLight.indirectDiffuse += diffuseColor.rgb * (1.0 - exp(-8.0 * dot(getHemisphereLightIrradiance(hemisphereLights[0], normal), vec3(0.3333)))) * wAo * ${low ? '0.24' : '0.22'};
            vec3 wV = normalize(vViewPosition), wRf = reflect(-wV, normal); float wF = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(normal, wV)), 5.0);
            reflectedLight.indirectSpecular += getHemisphereLightIrradiance(hemisphereLights[0], wRf) * RECIPROCAL_PI * wF * smoothstep(-0.1, 0.7, dot(wRf, hemisphereLights[0].direction)) * wAo * ${low ? '1.6' : '0.7'};
          #endif
        }`);
  };
  return m;
}
