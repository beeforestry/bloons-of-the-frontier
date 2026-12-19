// =============================================================================
// 3D VERLET WORM SWARM — instanced point-chain physics for the Worm Swarm enemy.
//  Each swarm is a writhing mound of dark-red fleshy segmented worms driven by
//  Verlet integration + distance constraints, rendered via a single InstancedMesh
//  of glossy wet-crimson capsules. Worms climb over barricades/walls/slopes,
//  violently scatter outward on bullet/explosion/split impacts, and crawl back
//  together to keep chasing.
// =============================================================================
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import type { Game } from '../game/Game';
import { standH } from '../data/terrain';

const NODES = 6; // 6 Verlet points -> 5 capsule segments per worm
const SEGS = NODES - 1;
const MAX_SWARMS = 20;

// Rich dark-red / wet-flesh palette (no glowing core)
const WORM_COLORS = [
  0x7a0d14, 0x8f121a, 0xa31822, 0x690a10, 0xb51f29, 0x821018, 0x99161e,
];

interface SwarmState {
  worms: number;
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  ox: Float32Array;
  oy: Float32Array;
  oz: Float32Array;
  seed: Float32Array; // per-worm random phase/orbit/color index
  lastScatter: number;
  scatterT: number; // > 0 while recovering from an impact scatter
  lastX: number;
  lastZ: number;
  t: number;
}

const UP = new THREE.Vector3(0, 1, 0);

export class WormSwarm3D {
  private mesh: THREE.InstancedMesh;
  private geo: THREE.CapsuleGeometry;
  private mat: THREE.MeshStandardMaterial;
  private swarms = new Map<Enemy, SwarmState>();
  private readonly wormsPerParent: number;
  private readonly wormsPerChild: number;
  private readonly cap: number;

  private readonly tmpM = new THREE.Matrix4();
  private readonly tmpP = new THREE.Vector3();
  private readonly tmpQ = new THREE.Quaternion();
  private readonly tmpS = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpC = new THREE.Color();
  private readonly tmpTint = new THREE.Color();

  constructor(private readonly scene: THREE.Scene, lowDetail: boolean) {
    this.wormsPerParent = lowDetail ? 18 : 30;
    this.wormsPerChild = lowDetail ? 12 : 18;
    this.cap = MAX_SWARMS * this.wormsPerParent * SEGS;

    // Glossy segmented worm capsule aligned on +Y
    this.geo = new THREE.CapsuleGeometry(0.072, 0.19, 4, lowDetail ? 5 : 7);
    this.mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.26,
      metalness: 0.08,
    });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, this.cap);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = !lowDetail;
    this.mesh.receiveShadow = true;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3).fill(1), 3);
    this.scene.add(this.mesh);
  }

  /** Sample terrain + low barricade/tower climb surface at world (wx, wz). */
  private climbFloor(g: Game, wx: number, wz: number, S: number): number {
    const mx = wx / S, my = wz / S;
    let h = standH(g.map, mx, my);
    // Climb over nearby towers/barricades (stone walls, bunkers, turrets)
    for (let i = 0; i < g.towers.length; i++) {
      const tw = g.towers[i];
      if (!tw.alive) continue;
      const dx = mx - tw.x, dy = my - tw.y;
      const r = (tw.data.id === 'stone_wall' ? 1.55 : 1.35) / S;
      const d2 = dx * dx + dy * dy;
      if (d2 < r * r) {
        const t = 1 - Math.sqrt(d2) / r;
        const wallH = tw.data.id === 'stone_wall' ? 1.55 : 1.8;
        const top = standH(g.map, tw.x, tw.y) + wallH * Math.min(1, t * 1.65);
        if (top > h) h = top;
      }
    }
    return h;
  }

  private createState(e: Enemy, cx: number, cy: number, cz: number): SwarmState {
    const worms = e.isSplitChild ? this.wormsPerChild : this.wormsPerParent;
    const total = worms * NODES;
    const px = new Float32Array(total);
    const py = new Float32Array(total);
    const pz = new Float32Array(total);
    const ox = new Float32Array(total);
    const oy = new Float32Array(total);
    const oz = new Float32Array(total);
    const seed = new Float32Array(worms * 4);
    const sc = e.scaleMul || 1;
    const spread = 0.55 * sc;
    let s = ((e.uid * 2654435761) ^ 0x9e3779b9) >>> 0;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    for (let w = 0; w < worms; w++) {
      const ang = rnd() * Math.PI * 2;
      const rad = (0.12 + rnd() * 0.88) * spread;
      const hx = cx + Math.cos(ang) * rad;
      const hz = cz + Math.sin(ang) * rad;
      const hy = cy + 0.08 + rnd() * 0.42 * sc;
      seed[w * 4 + 0] = rnd() * Math.PI * 2; // phase
      seed[w * 4 + 1] = 0.35 + rnd() * 0.65; // radial slot
      seed[w * 4 + 2] = (rnd() - 0.5) * 2;   // orbit sign/speed
      seed[w * 4 + 3] = Math.floor(rnd() * WORM_COLORS.length); // color idx

      const segLen = 0.19 * sc;
      for (let j = 0; j < NODES; j++) {
        const idx = w * NODES + j;
        const x = hx - Math.cos(ang) * j * segLen * 0.7;
        const z = hz - Math.sin(ang) * j * segLen * 0.7;
        const y = Math.max(cy + 0.04, hy - j * 0.025);
        px[idx] = ox[idx] = x;
        py[idx] = oy[idx] = y;
        pz[idx] = oz[idx] = z;
      }
    }

    const st: SwarmState = {
      worms, px, py, pz, ox, oy, oz, seed,
      lastScatter: 0,
      scatterT: 0,
      lastX: cx,
      lastZ: cz,
      t: rnd() * 10,
    };

    // If spawned as a split child with an initial burst, scatter immediately!
    if (e.scatterSeq > 0) {
      this.applyScatter(st, cx, cy, cz, e.scatterPower || 2.0, e.scatterFx, e.scatterFy, 1);
      st.lastScatter = e.scatterSeq;
    }
    return st;
  }

  private applyScatter(
    st: SwarmState, cx: number, cy: number, cz: number,
    power: number, fx: number, fy: number, S: number,
  ) {
    st.scatterT = Math.min(1.1, 0.42 + power * 0.28);
    const hasSrc = Number.isFinite(fx) && Number.isFinite(fy);
    const sdx = hasSrc ? cx - fx * S : 0;
    const sdz = hasSrc ? cz - fy * S : 0;
    const sl = Math.hypot(sdx, sdz) || 1;
    const pushX = hasSrc ? (sdx / sl) * power * 0.06 : 0;
    const pushZ = hasSrc ? (sdz / sl) * power * 0.06 : 0;

    for (let w = 0; w < st.worms; w++) {
      const ph = st.seed[w * 4 + 0];
      const rad = st.seed[w * 4 + 1];
      const baseAng = ph + st.t * 3.1;
      const burst = (0.075 + rad * 0.095) * power;
      const vx = Math.cos(baseAng) * burst + pushX;
      const vz = Math.sin(baseAng) * burst + pushZ;
      const vy = (0.06 + rad * 0.085) * power;
      for (let j = 0; j < NODES; j++) {
        const idx = w * NODES + j;
        const k = 1 - j * 0.08;
        st.ox[idx] = st.px[idx] - vx * k;
        st.oy[idx] = st.py[idx] - vy * k;
        st.oz[idx] = st.pz[idx] - vz * k;
      }
    }
  }

  update(dt: number, g: Game, S: number, enemies: Enemy[], elemTint: (e: Enemy) => number | null) {
    const step = Math.min(0.033, Math.max(0.001, dt));
    const live = new Set<Enemy>();
    let inst = 0;

    for (let ei = 0; ei < enemies.length && ei < MAX_SWARMS; ei++) {
      const e = enemies[ei];
      if (!e.alive) continue;
      live.add(e);

      const cx = e.x * S;
      const cz = e.y * S;
      const cy = this.climbFloor(g, cx, cz, S);
      const sc = e.scaleMul || 1;

      let st = this.swarms.get(e);
      if (!st) {
        st = this.createState(e, cx, cy, cz);
        this.swarms.set(e, st);
      }

      // If teleported far (e.g. Breakwater unstuck), re-center smoothly
      if ((cx - st.lastX) ** 2 + (cz - st.lastZ) ** 2 > 16) {
        const dx = cx - st.lastX, dz = cz - st.lastZ;
        for (let i = 0; i < st.px.length; i++) {
          st.px[i] += dx; st.ox[i] += dx;
          st.pz[i] += dz; st.oz[i] += dz;
          st.py[i] = cy + 0.25; st.oy[i] = cy + 0.25;
        }
      }
      st.lastX = cx;
      st.lastZ = cz;

      if (e.scatterSeq !== st.lastScatter) {
        this.applyScatter(st, cx, cy, cz, e.scatterPower || 0.8, e.scatterFx, e.scatterFy, S);
        st.lastScatter = e.scatterSeq;
      }
      if (st.scatterT > 0) st.scatterT = Math.max(0, st.scatterT - step);

      st.t += step * (e.isSplitChild ? 8.2 : 6.4);

      const segLen = 0.19 * sc;
      const moundR = 0.85 * sc;
      const moundH = 0.72 * sc;
      const damp = st.scatterT > 0 ? 0.90 : 0.82;
      const grav = -15 * step * step;
      const reformK = st.scatterT > 0.25 ? 0.045 : 0.24; // loose during scatter, snaps back into mound
      const fwdX = Math.cos(e.ang), fwdZ = Math.sin(e.ang);
      const sideX = -fwdZ, sideZ = fwdX;

      // 1. Verlet integration + head writhing & reform steering
      for (let w = 0; w < st.worms; w++) {
        const ph = st.seed[w * 4 + 0];
        const slot = st.seed[w * 4 + 1];
        const orb = st.seed[w * 4 + 2];

        // Target for worm head: swirling, crawling over the mound dome
        const theta = ph + st.t * (0.45 + Math.abs(orb) * 0.45) * (orb >= 0 ? 1 : -1);
        const slither = Math.sin(st.t * 2.1 + ph * 2.0) * 0.18 * sc;
        const r = moundR * (0.22 + slot * 0.78);
        const tx = cx + Math.cos(theta) * r + sideX * slither + fwdX * (0.14 * sc * Math.sin(st.t + ph));
        const tz = cz + Math.sin(theta) * r + sideZ * slither + fwdZ * (0.14 * sc * Math.sin(st.t + ph));
        const dome = Math.max(0, 1 - (r / (moundR * 1.15)) ** 2);
        const crawlLift = (0.06 + dome * moundH + Math.abs(Math.sin(st.t * 1.7 + ph)) * 0.22 * sc);
        const headFloor = this.climbFloor(g, tx, tz, S);
        const ty = headFloor + crawlLift;

        for (let j = 0; j < NODES; j++) {
          const idx = w * NODES + j;
          const x = st.px[idx], y = st.py[idx], z = st.pz[idx];
          let vx = (x - st.ox[idx]) * damp;
          let vy = (y - st.oy[idx]) * damp + grav;
          let vz = (z - st.oz[idx]) * damp;
          st.ox[idx] = x; st.oy[idx] = y; st.oz[idx] = z;

          let nx = x + vx;
          let ny = y + vy;
          let nz = z + vz;

          if (j === 0) {
            // Pull head toward writhing mound target
            nx += (tx - nx) * reformK;
            ny += (ty - ny) * (reformK * 0.85);
            nz += (tz - nz) * reformK;
          } else {
            // Subtle body undulation so tails writhe organically
            const wave = Math.sin(st.t * 2.4 - j * 0.9 + ph) * 0.016 * sc;
            nx += -Math.sin(theta) * wave;
            nz += Math.cos(theta) * wave;
            // Gentle cohesion pull toward center so scattered worms crawl back
            if (st.scatterT < 0.35) {
              nx += (cx - nx) * 0.025;
              nz += (cz - nz) * 0.025;
            }
          }

          // Floor & barricade climbing clamp
          const fl = j === 0 ? headFloor : cy;
          const minY = fl + 0.042 * sc;
          if (ny < minY) ny = minY;

          st.px[idx] = nx; st.py[idx] = ny; st.pz[idx] = nz;
        }
      }

      // 2. Distance constraints (2 iterations keeps chains snappy & fast)
      for (let iter = 0; iter < 2; iter++) {
        for (let w = 0; w < st.worms; w++) {
          const base = w * NODES;
          for (let j = 0; j < SEGS; j++) {
            const a = base + j, b = a + 1;
            const dx = st.px[b] - st.px[a];
            const dy = st.py[b] - st.py[a];
            const dz = st.pz[b] - st.pz[a];
            const d = Math.hypot(dx, dy, dz) || 1e-4;
            const diff = (d - segLen) / d;
            const wa = j === 0 ? 0.32 : 0.5;
            const wb = 1 - wa;
            st.px[a] += dx * diff * wa; st.py[a] += dy * diff * wa; st.pz[a] += dz * diff * wa;
            st.px[b] -= dx * diff * wb; st.py[b] -= dy * diff * wb; st.pz[b] -= dz * diff * wb;
            const minY = cy + 0.04 * sc;
            if (st.py[b] < minY) st.py[b] = minY;
          }
        }
      }

      // 3. Emit instanced capsule matrices
      const tn = elemTint(e);
      const flash = e.hitFlash > 0 ? Math.min(1, e.hitFlash * 9) * 0.45 : 0;

      for (let w = 0; w < st.worms; w++) {
        const base = w * NODES;
        const baseHex = WORM_COLORS[st.seed[w * 4 + 3] | 0] ?? 0x8f121a;
        for (let j = 0; j < SEGS; j++) {
          if (inst >= this.cap) break;
          const a = base + j, b = a + 1;
          const ax = st.px[a], ay = st.py[a], az = st.pz[a];
          const bx = st.px[b], by = st.py[b], bz = st.pz[b];
          const dx = bx - ax, dy = by - ay, dz = bz - az;
          const len = Math.hypot(dx, dy, dz) || 0.001;

          this.tmpP.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
          this.tmpDir.set(dx / len, dy / len, dz / len);
          this.tmpQ.setFromUnitVectors(UP, this.tmpDir);

          // Taper slightly toward head and tail for organic worm silhouette
          const taper = j === 0 ? 0.92 : j === SEGS - 1 ? 0.65 : 1.05;
          const radScale = sc * taper * 1.15;
          const lenScale = Math.max(0.45, len / 0.26);
          this.tmpS.set(radScale, lenScale, radScale);
          this.tmpM.compose(this.tmpP, this.tmpQ, this.tmpS);
          this.mesh.setMatrixAt(inst, this.tmpM);

          this.tmpC.setHex(baseHex);
          // Slight darkening toward tail for fleshy segmentation readability
          if (j === SEGS - 1) this.tmpC.multiplyScalar(0.82);
          if (tn != null) this.tmpC.lerp(this.tmpTint.setHex(tn), 0.55);
          if (flash > 0) this.tmpC.lerp(this.tmpTint.setHex(0xff7070), flash);
          this.mesh.setColorAt(inst, this.tmpC);
          inst++;
        }
      }
    }

    // Prune dead swarms
    for (const e of this.swarms.keys()) {
      if (!live.has(e)) this.swarms.delete(e);
    }

    this.mesh.count = inst;
    this.mesh.visible = inst > 0;
    if (inst > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
    this.swarms.clear();
  }
}
