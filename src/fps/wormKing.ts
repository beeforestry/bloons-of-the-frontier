// t243: The Worm King in 3D: the giant fanged worms that rear up out of its heap. The heap itself is the fluid one of wormSwarm.ts, several
// lobes of it (see `lobesOf`): when a piece tears off, its lobe is gone and the new swarm carries the very same worms away.
// Each giant is one tube bent on the CPU along a swaying neck (a few hundred points), with a round lamprey mouth: a dark throat, two rings of
// teeth and four hooked fangs that open when it strikes.
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import { curve } from './attackMoves';
import type { Track } from './attackTrack';

const RINGS = 25, SIDES = 12, MOUTH = 4, ROWS = RINGS + MOUTH; // rings of the body, then the lip rolled inwards
/** reach (m), thickness, foot: ahead / aside (m), phase */
const NECKS = [{ h: 4.6, r: 0.5, a: 0.1, b: 0, p: 0 }, { h: 3.3, r: 0.36, a: -0.35, b: 1.0, p: 2.1 }, { h: 2.9, r: 0.33, a: -0.25, b: -1.05, p: 4.3 }] as const;
export const KING_TOP = 3.6;

interface Neck { mesh: THREE.Mesh; pos: Float32Array; nor: Float32Array; teeth: THREE.Mesh; fangs: THREE.Object3D[] }
interface King { root: THREE.Group; necks: Neck[]; strike: number; rear: number; size: number; yaw: number; bite: number }

/** How many lobes of worms the heap still has (by health), and where they sit. */
export function lobesOf(e: Enemy, max: number): number { return Math.max(1, Math.ceil((max * Math.max(0, e.hp)) / Math.max(1, e.maxHp))); }
/** One lobe: the boss itself as far as the swarm drawing cares (hits, stuns, frost), at its own place and with its own worms. */
export function lobe(e: Enemy, i: number): Enemy { return Object.assign(Object.create(e) as Enemy, { uid: e.uid * 16 + i, scaleMul: i ? 1.35 : 1.75, isSplitChild: false }); }
export function placeLobe(l: Enemy, e: Enemy, i: number, t: number, S: number) {
  const a = i * 2.4 + Math.sin(t * 0.35 + i) * 0.5, r = i ? 1.45 + 0.2 * Math.sin(t * 0.8 + i * 2) : 0;
  l.x = e.x + (Math.cos(a) * r) / S; l.y = e.y + (Math.sin(a) * r) / S; l.ang = e.ang; l.alive = e.alive;
}

/** t257: how far a neck is whipped down (1 = flat ahead), by seconds after the blow. The giants take turns to bite; all three come down for the lash and, one after the other, to open the ground. */
const FANGS = [[0, 0], [0.04, -0.12], [0.1, 1.05, 1], [0.2, 0.95], [0.5, 0]] as const, LASH = [[0, -0.1], [0.07, 1.3, 1], [0.24, 1.2], [0.6, 0]] as const, PLUNGE = [[0, -0.1], [0.09, 1.45, 1], [0.35, 1.35], [0.75, 0]] as const, SHED = [[0, 0], [0.08, 1], [0.35, 0.8], [0.7, 0]] as const;
function blow(k: Track, i: number): number { if (k.p < 0) return 0; if (k.k === 'fangs') { const o = (i + k.act.n) % 3; return curve(FANGS, k.p - o * 0.07) * (o ? 0.8 : 1); } return k.k === 'lash' ? curve(LASH, k.p - i * 0.03) : k.k === 'erupt' ? curve(PLUNGE, k.p - i * 0.14) : 0; }
const tmp = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), M4 = new THREE.Matrix4();

export class WormKings {
  private kings = new Map<Enemy, King>(); private skin: THREE.MeshStandardMaterial; private bone: THREE.MeshStandardMaterial; private toothGeo: THREE.BufferGeometry; private fangGeo: THREE.BufferGeometry;
  constructor(private scene: THREE.Scene, private low: boolean) {
    this.skin = low ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34 }) : new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 });
    this.skin.side = THREE.DoubleSide; this.bone = new THREE.MeshStandardMaterial({ color: 0xe8dcb8, roughness: 0.45 });
    this.toothGeo = teeth(); this.fangGeo = fang();
  }
  get count() { return this.kings.size; }
  private make(): King {
    const root = new THREE.Group(); root.name = 'worm-king';
    const necks = NECKS.map((c) => {
      const n = ROWS * SIDES, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), idx: number[] = [], C = new THREE.Color(), k = this.low ? 1.2 : 1;
      for (let i = 0; i < ROWS; i++) for (let j = 0; j < SIDES; j++) {
        const s = i / (RINGS - 1), belly = 0.5 + 0.5 * Math.cos((j / SIDES) * 6.2832);
        if (i >= RINGS + 1) C.setHex(i >= RINGS + 2 ? 0x140204 : 0x5a0c12); else if (i >= RINGS - 1) C.setHex(0xc8545a); else C.setHex(i % 2 ? 0x7c0a11 : 0x4e060b).lerp(tmpC.setHex(0xb4483f), belly * 0.42 + s * 0.12);
        C.multiplyScalar(k); col.set([C.r, C.g, C.b], (i * SIDES + j) * 3);
        if (i < ROWS - 1) { const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES); idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
      const mesh = new THREE.Mesh(g, this.skin); mesh.frustumCulled = false; mesh.castShadow = !this.low; mesh.receiveShadow = true;
      const tm = new THREE.Mesh(this.toothGeo, this.bone); tm.matrixAutoUpdate = false; tm.scale.setScalar(c.r); const fangs = [0, 1, 2, 3].map((q) => { const o = new THREE.Group(); o.rotation.z = Math.PI / 4 + (q * Math.PI) / 2; const f = new THREE.Mesh(this.fangGeo, this.bone); f.position.x = 1.02; o.add(f); tm.add(o); return f as THREE.Object3D; });
      root.add(mesh, tm); return { mesh, pos, nor, teeth: tm, fangs };
    });
    this.scene.add(root); return { root, necks, strike: 0, rear: 0, size: 1, yaw: 0, bite: 0 };
  }
  /** Pose the giants of `e` standing at x, y, z (m). wind: 0..1 while it rears back for a blow. */
  pose(e: Enemy, x: number, y: number, z: number, yaw: number, t: number, dt: number, wind: number, tint: number | null, tk: Track | null = null) {
    let k = this.kings.get(e); if (!k) { this.kings.set(e, k = this.make()); k.yaw = yaw; k.size = 0.1; k.bite = e.ov.biteCd ?? 0; }
    let d = yaw - k.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); k.yaw += d * Math.min(1, dt * 7);
    const bc = e.ov.biteCd ?? 0; if (bc > k.bite + 0.05 || (k.rear > 0.6 && wind <= 0)) k.strike = 1; k.bite = bc; k.strike = Math.max(0, k.strike - dt * 2.4); k.rear += (wind - k.rear) * Math.min(1, dt * 9);
    const hp = Math.max(0, e.hp / Math.max(1, e.maxHp)), still = e.el?.frozenT > 0 || e.stunT > 0 ? 0.1 : 1; k.size += (0.72 + 0.28 * hp - k.size) * Math.min(1, dt * 3);
    k.root.visible = true; k.root.position.set(x, y, z); k.root.rotation.y = -k.yaw; this.skin.color.setHex(tint ?? 0xffffff);
    if (tk) { k.strike = 0; if (tk.coil > 0) k.rear = Math.max(k.rear, tk.coil * 0.75); } // t257: its attacks are followed blow by blow
    const hit = Math.sin(Math.min(1, (1 - k.strike) * 1.6) * Math.PI) * (k.strike > 0 ? 1 : 0);
    k.necks.forEach((n, i) => {
      const c = NECKS[i], lag = tk ? blow(tk, i) : Math.max(0, hit - i * 0.12), wild = tk?.k === 'shed' ? curve(SHED, tk.p) : 0, tt = t * (0.9 + i * 0.13) * still + c.p, H = c.h * k!.size, R = c.r * (0.7 + 0.3 * k!.size), L = H / (RINGS - 1), open = Math.min(1, 0.28 + 0.12 * Math.sin(tt * 2.3) + lag + k!.rear * 0.8);
      let px = c.a * 1.2, py = -0.35, pz = c.b * 1.1; const pos = n.pos, nor = n.nor;
      const ring = (row: number, r: number, inside: number) => { for (let j = 0; j < SIDES; j++) { const q = (j / SIDES) * 6.2832, cx = Math.cos(q), sy = Math.sin(q), o = (row * SIDES + j) * 3, nx = N.x * cx + B.x * sy, ny = N.y * cx + B.y * sy, nz = N.z * cx + B.z * sy; pos[o] = px + nx * r; pos[o + 1] = py + ny * r; pos[o + 2] = pz + nz * r; nor[o] = nx * inside; nor[o + 1] = ny * inside; nor[o + 2] = nz * inside; } };
      for (let j = 0; j < RINGS; j++) {
        // it climbs out nearly straight, arches over and looks ahead; it draws itself up before a blow and whips down with it
        const s = j / (RINGS - 1), up = 1.72 - 1.95 * Math.pow(s, 1.9) + k!.rear * (0.75 * s) - lag * (1.15 * s + 0.35 * s * s) + 0.13 * Math.sin(tt * 1.7 - s * 3.4), side = (0.34 * Math.sin(tt * 1.1 - s * 3) + c.b * 0.3 * (1 - s)) * Math.max(0, 1 - lag * 0.7) + wild * (c.b * 0.7 + 0.5 * Math.sin(t * 26 + i * 2 - s * 4) * s);
        T.set(Math.cos(up) * Math.cos(side), Math.sin(up), Math.cos(up) * Math.sin(side) + side * 0.5).normalize(); if (j) { px += T.x * L * (1 + lag * 0.35); py += T.y * L; pz += T.z * L; }
        N.set(-Math.sin(up), Math.cos(up), 0); N.addScaledVector(T, -N.dot(T)).normalize().negate(); B.crossVectors(T, N);
        const swell = 1 + (0.1 + 0.28 * wild) * Math.sin(tt * 3 - s * 9 + wild * t * 18), taper = 1.18 - 0.42 * s + (s > 0.86 ? (s - 0.86) * (1.6 + open * 1.4) : 0);
        ring(j, R * taper * swell * (j % 2 ? 1.05 : 0.95), 1);
      }
      const lip = R * (0.98 + open * 0.2), hx = px, hy = py, hz = pz, step = (m: number) => { px = hx + T.x * R * m; py = hy + T.y * R * m; pz = hz + T.z * R * m; };
      step(0.16); ring(RINGS, lip, 0.3); step(0.02); ring(RINGS + 1, lip * 0.74, -1); step(-0.5); ring(RINGS + 2, lip * 0.42, -1); step(-0.8); ring(RINGS + 3, 0.01, -1);
      (n.mesh.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true; (n.mesh.geometry.attributes.normal as THREE.BufferAttribute).needsUpdate = true;
      step(0.1); M4.makeBasis(N, B, T); n.teeth.matrix.copy(M4).scale(tmp.setScalar(lip)).setPosition(px, py, pz); n.teeth.matrixWorldNeedsUpdate = true;
      for (const f of n.fangs) f.rotation.y = -0.75 + open * 1.15;
    });
  }
  hide(e: Enemy) { const k = this.kings.get(e); if (k) k.root.visible = false; }
  sweep(live: Set<Enemy>) { for (const [e, k] of this.kings) if (!live.has(e)) { this.drop(k); this.kings.delete(e); } }
  private drop(k: King) { this.scene.remove(k.root); for (const n of k.necks) n.mesh.geometry.dispose(); }
  dispose() { for (const k of this.kings.values()) this.drop(k); this.kings.clear(); this.skin.dispose(); this.bone.dispose(); this.toothGeo.dispose(); this.fangGeo.dispose(); }
}
const tmpC = new THREE.Color();
/** Two rings of small teeth pointing into a mouth of radius 1 that opens along +z. */
function teeth(): THREE.BufferGeometry {
  const P: number[] = [], add = (a: number, r: number, z: number, l: number, w: number) => {
    const c = Math.cos(a), s = Math.sin(a), tip = [c * (r - l), s * (r - l), z + l * 0.35], q = [[r, -w, 0], [r, w, 0], [r, 0, w * 1.6]].map(([R, o, h]) => [c * R - s * o, s * R + c * o, z + h]);
    for (let i = 0; i < 3; i++) P.push(...q[i], ...q[(i + 1) % 3], ...tip);
  };
  for (let i = 0; i < 14; i++) add((i / 14) * 6.2832, 0.88, 0.02, 0.32, 0.07); for (let i = 0; i < 10; i++) add((i / 10) * 6.2832 + 0.2, 0.62, -0.28, 0.26, 0.06);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
/** A hooked fang: from the lip forwards, its point bent back in. */
function fang(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.13, 1.15, 6, 5), p = g.attributes.position; g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5);
  for (let i = 0; i < p.count; i++) { const z = Math.max(0, p.getZ(i)); p.setX(i, p.getX(i) - z * z * 0.42); } g.computeVertexNormals(); return g;
}
