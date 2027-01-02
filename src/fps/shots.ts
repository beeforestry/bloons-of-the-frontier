// t206: what towers and troops throw, seen in first person. Every projectile kind has its own small model (a melon is a melon),
// leaves its shooter's muzzle, flies straight at the body it was aimed at, trails light or fire, and bursts where it lands.
// All light (beams, tracers, trails, halos, puffs) is one instanced draw of camera-facing capsules, so lasers have real thickness.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Projectile } from '../entities/Projectile';
import type { ProjectileKind } from '../core/types';
import type { Vfx3D } from './vfx3d';
import { GUN_SHOTS, TRACER_SHOTS } from '../core/combatFx';

/** Paint a geometry one colour (or by a function of the vertex) and make it mergeable. */
type Paint = number | ((x: number, y: number, z: number) => number);
function part(g: THREE.BufferGeometry, col: Paint): THREE.BufferGeometry {
  const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.setHex(typeof col === 'number' ? col : col(p.getX(i), p.getY(i), p.getZ(i))); a.set([c.r, c.g, c.b], i * 3); }
  n.setAttribute('color', new THREE.BufferAttribute(a, 3)); n.deleteAttribute('uv'); return n;
}
const merge = (...g: THREE.BufferGeometry[]) => mergeGeometries(g)!;
const rod = (r0: number, r1: number, len: number, x: number, col: Paint, seg = 7) => part(new THREE.CylinderGeometry(r1, r0, len, seg).rotateZ(-Math.PI / 2).translate(x, 0, 0), col); // r1 = front end
const ball = (r: number, col: Paint, x = 0, y = 0, z = 0, w = 12, h = 9) => part(new THREE.SphereGeometry(r, w, h).translate(x, y, z), col);
function plate(pts: [number, number][], depth: number, col: Paint) { // a flat blade lying in the ground plane
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return part(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 }).translate(0, 0, -depth / 2).rotateX(Math.PI / 2), col);
}
const starPts = (n: number, R: number, r: number): [number, number][] => Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * Math.PI * 2, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; });

/** t257: the dart a Monkey Soldier throws, as it is in his hand (fpOld.ts): wood and green feathers, a leaf of steel. */
const HAND_DART = () => merge(rod(0.014, 0.014, 0.42, 0, 0x8a6236, 6), rod(0.017, 0.017, 0.04, -0.1, 0x39471c, 6), rod(0.017, 0.017, 0.04, 0.12, 0x39471c, 6), rod(0.032, 0.0, 0.16, 0.29, 0xcfd6de, 6), ...[0, 1, 2].map((i) => part(plate([[-0.3, 0.014], [-0.33, 0.1], [-0.24, 0.1], [-0.12, 0.014]], 0.008, 0x55702a).rotateX(i * Math.PI * 2 / 3), i ? 0x6a8a36 : 0x4a6224)));
/** Models in metres, nose along +X. */
const MODEL: Partial<Record<ProjectileKind, () => THREE.BufferGeometry>> = {
  // striped watermelon with a stem and a glowing crack of embers
  melon: () => merge(part(new THREE.SphereGeometry(0.42, 40, 12).rotateZ(Math.PI / 2).scale(1.2, 1, 1), (x, y, z) => Math.cos(Math.atan2(y, z) * 10) > 0.1 + Math.sin(x * 22) * 0.25 ? 0x15481a : 0x7ccf4c),
    rod(0.05, 0.03, 0.2, -0.56, 0x7a5a2a, 5), part(new THREE.TorusGeometry(0.425, 0.03, 4, 18, 2.2).rotateY(0.5), 0xffa030)),
  dart: () => merge(rod(0.045, 0.045, 0.75, 0, 0x8a5a2e, 6), rod(0.085, 0.0, 0.34, 0.52, 0xdfe6ee, 8), plate([[-0.55, 0], [-0.42, 0.19], [-0.2, 0.03], [-0.2, -0.03], [-0.42, -0.19]], 0.015, 0xe2342c),
    part(plate([[-0.55, 0], [-0.42, 0.19], [-0.2, 0.03], [-0.2, -0.03], [-0.42, -0.19]], 0.015, 0xe2342c).rotateX(Math.PI / 2), 0xffc93a)),
  arrow: () => merge(rod(0.03, 0.03, 1.1, 0, 0x7a5228, 6), rod(0.08, 0.0, 0.24, 0.66, 0xdfe6ee, 4), plate([[-0.6, 0.12], [-0.35, 0.02], [-0.35, -0.02], [-0.6, -0.12]], 0.012, 0xf4f4f4)),
  pea: () => merge(ball(0.24, 0x4fd63a), ball(0.09, 0xd8ffb8, 0.1, 0.14, 0.08, 6, 5)),
  gpea: () => merge(ball(0.24, 0xc8142a, 0, 0, 0.17), ball(0.24, 0xe02438, 0, 0, -0.17), ball(0.07, 0xffc0c0, 0.08, 0.15, 0.2, 6, 5), rod(0.025, 0.02, 0.42, -0.26, 0x4a7a24, 5), plate([[-0.45, 0], [-0.32, 0.12], [-0.14, 0], [-0.32, -0.12]], 0.02, 0x5fae35)),
  seed: () => part(new THREE.SphereGeometry(0.17, 9, 7).scale(1.7, 0.8, 1), (x, _y, z) => Math.abs(z) < 0.03 ? 0x8a6a34 : x > 0.16 ? 0xfff6d0 : 0xf2d070),
  shuriken: () => merge(plate(starPts(4, 0.4, 0.12), 0.03, 0xaeb8c6), part(new THREE.CylinderGeometry(0.09, 0.09, 0.1, 8), 0x2a3140)),
  star: () => merge(plate(starPts(5, 0.4, 0.18), 0.1, 0xffd52e), ball(0.12, 0xfff6b0, 0, 0.04, 0, 8, 6)),
  ice: () => merge(rod(0.17, 0, 0.6, 0.28, (_x, y) => y > 0 ? 0xf0fcff : 0x7fd4ff, 5), rod(0, 0.17, 0.3, -0.17, 0x9fe2ff, 5), part(new THREE.OctahedronGeometry(0.13).translate(-0.1, 0.12, 0.1), 0xd6f6ff)),
  glue: () => merge(ball(0.26, 0x9be04a), ball(0.15, 0x86cf38, -0.25, 0.03, 0, 8, 6), ball(0.09, 0x86cf38, -0.44, -0.02, 0, 6, 5)),
  boomerang: () => plate([[0.3, 0], [0.18, 0.17], [-0.42, 0.62], [-0.56, 0.5], [0.02, 0], [-0.56, -0.5], [-0.42, -0.62], [0.18, -0.17]], 0.05, (x) => x < -0.34 ? 0xd23a2a : 0xd79a4a),
  shell: () => merge(rod(0.13, 0.13, 0.5, -0.05, 0x4a5236, 10), rod(0.13, 0.02, 0.34, 0.37, 0x6a7450, 10), rod(0.14, 0.14, 0.07, -0.18, 0xd9a43a, 10), rod(0.132, 0.132, 0.05, 0.1, 0xe8c52e, 10)),
  // the destroyer's missile, as on its map picture: long pale body, dark seeker nose with a red collar, small wings amidships, tail fins, nozzle
  missile: () => merge(rod(0.13, 0.13, 1.6, -0.15, 0xe2e6e8, 16), rod(0.13, 0.095, 0.24, 0.77, 0x34383e, 16), rod(0.095, 0.01, 0.26, 1.02, 0x34383e, 16), rod(0.136, 0.136, 0.1, 0.6, 0xc83424, 16), rod(0.135, 0.135, 0.06, -0.32, 0xc83424, 16), rod(0.137, 0.137, 0.12, -0.88, 0x22262b, 16), rod(0.1, 0.065, 0.14, -1.0, 0x3a3f46, 12),
    ...[0, 1, 2, 3].map((i) => part(plate([[-0.2, 0.11], [-0.22, 0.29], [0.0, 0.29], [0.26, 0.11]], 0.008, 0x565c64).rotateX(i * Math.PI / 2), i % 2 ? 0xc83424 : 0x565c64)),
    ...[0, 1, 2, 3].map((i) => part(plate([[-0.92, 0.1], [-1.0, 0.38], [-0.8, 0.38], [-0.56, 0.1]], 0.012, 0x4a5058).rotateX(i * Math.PI / 2), 0x4a5058))),
  // the Anti-Tank Trooper's: short and slim, olive, a yellow band behind the dark tip, four fins that folded out
  rocket: () => merge(rod(0.055, 0.055, 0.56, -0.05, 0x5c6446, 10), rod(0.056, 0.056, 0.05, 0.14, 0xd9a92e, 10), rod(0.055, 0.02, 0.17, 0.315, 0x2c3034, 10), rod(0.02, 0.0, 0.06, 0.43, 0x8a9096, 8), rod(0.05, 0.035, 0.07, -0.365, 0x2a2d30, 10),
    ...[0, 1, 2, 3].map((i) => part(plate([[-0.34, 0.05], [-0.4, 0.17], [-0.3, 0.17], [-0.16, 0.05]], 0.006, 0x3a4036).rotateX(i * Math.PI / 2 + 0.785), 0x3a4036))),
  flak: () => merge(rod(0.09, 0.09, 0.34, 0, 0x3d434b, 8), rod(0.09, 0.0, 0.2, 0.27, 0xc87a30, 8)),
  acid_vial: () => merge(rod(0.15, 0.15, 0.34, -0.06, 0x8dff2a, 10), rod(0.152, 0.152, 0.12, 0.17, 0xe6fff4, 10), rod(0.15, 0.07, 0.1, 0.28, 0xe6fff4, 10), rod(0.07, 0.07, 0.14, 0.4, 0x9a6432, 8)),
  acid_can: () => merge(rod(0.24, 0.24, 0.66, 0, 0x6b7376, 12), rod(0.25, 0.25, 0.2, 0, 0x9cff3a, 12), rod(0.25, 0.25, 0.05, 0.3, 0xffd23a, 12), rod(0.25, 0.25, 0.05, -0.3, 0xffd23a, 12)),
  magic: () => merge(part(new THREE.IcosahedronGeometry(0.2, 1), 0xe3a8ff), part(new THREE.TorusGeometry(0.34, 0.025, 5, 18).rotateX(1.1), 0xb050ff)),
};
/** Light of each kind: colour, half-width (m), trail length (m), halo radius (m); fire = flames and smoke behind it. */
interface Look { c: number; w: number; len: number; halo: number; a: number; fire?: boolean; /** t247: leaves a pale trail that hangs in the air */ smoke?: boolean; spin?: 'flat' | 'tumble' | 'roll' }
const LOOK: Record<ProjectileKind, Look> = {
  melon: { c: 0xff7a1e, w: 0.34, len: 2.2, halo: 1.0, a: 0.75, fire: true, spin: 'tumble' }, dart: { c: 0xffffff, w: 0.05, len: 2.4, halo: 0, a: 0.4 }, arrow: { c: 0xffffff, w: 0.04, len: 2, halo: 0, a: 0.35 },
  pea: { c: 0x6dff4a, w: 0.17, len: 1.6, halo: 0.5, a: 0.55, spin: 'roll' }, gpea: { c: 0xff4a4a, w: 0.2, len: 1.8, halo: 0.7, a: 0.6, spin: 'roll' }, seed: { c: 0xd8ff8a, w: 0.09, len: 1.8, halo: 0.3, a: 0.55 },
  shuriken: { c: 0xcfe0ff, w: 0.08, len: 1.6, halo: 0, a: 0.45, spin: 'flat' }, star: { c: 0xffd83a, w: 0.2, len: 2.4, halo: 0.75, a: 0.7, spin: 'flat' }, boomerang: { c: 0xffd9a0, w: 0.1, len: 1.4, halo: 0, a: 0.35, spin: 'flat' },
  ice: { c: 0x8fe0ff, w: 0.16, len: 2, halo: 0.55, a: 0.65 }, glue: { c: 0xa6ff4d, w: 0.15, len: 1.2, halo: 0.35, a: 0.5 }, magic: { c: 0xb050ff, w: 0.24, len: 2.6, halo: 0.95, a: 0.8, spin: 'tumble' },
  shell: { c: 0xffa040, w: 0.17, len: 2.6, halo: 0.45, a: 0.8, fire: true }, missile: { c: 0xffb060, w: 0.19, len: 2.6, halo: 0.7, a: 0.85, fire: true, smoke: true }, rocket: { c: 0xffb060, w: 0.09, len: 1.3, halo: 0.42, a: 0.85, fire: true, smoke: true }, flak: { c: 0xffa040, w: 0.12, len: 3, halo: 0.4, a: 0.8 },
  bullet: { c: 0xffc45a, w: 0.075, len: 3.6, halo: 0.22, a: 1 }, laser: { c: 0xff2a2a, w: 0.14, len: 4, halo: 0.4, a: 1 }, rail: { c: 0x5ab8ff, w: 0.16, len: 6, halo: 0.5, a: 1 }, tesla: { c: 0x6fd0ff, w: 0.14, len: 3, halo: 0.6, a: 1 },
  acid_vial: { c: 0x9cff3a, w: 0.14, len: 1.4, halo: 0.6, a: 0.6, spin: 'tumble' }, acid_spray: { c: 0x9cff3a, w: 0.16, len: 2, halo: 0.3, a: 0.6 }, acid_can: { c: 0x9cff3a, w: 0.2, len: 1.6, halo: 0.8, a: 0.6, spin: 'tumble' }, bee: { c: 0xffd22a, w: 0.04, len: 0.8, halo: 0, a: 0.25 },
};

const MAX = 1500, D = new THREE.Object3D(), C = new THREE.Color();
/** Camera-facing glowing capsules, one draw call. */
class Glow {
  readonly mesh: THREE.Mesh; n = 0; peak = 0;
  private a = new Float32Array(MAX * 3); private b = new Float32Array(MAX * 3); private c = new Float32Array(MAX * 3); private k = new Float32Array(MAX * 4);
  private geo = new THREE.InstancedBufferGeometry();
  constructor(scene: THREE.Scene) {
    const g = this.geo; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, arr, s] of [['iA', this.a, 3], ['iB', this.b, 3], ['iC', this.c, 3], ['iK', this.k, 4]] as const) g.setAttribute(n, new THREE.InstancedBufferAttribute(arr, s).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec3 iA, iB, iC; attribute vec4 iK; varying vec3 vC; varying vec4 vK; varying vec3 vP;
        void main() {
          vec3 a = (viewMatrix * vec4(iA, 1.)).xyz, b = (viewMatrix * vec4(iB, 1.)).xyz; const float N = -.12;
          if (a.z > N && b.z < N) a = mix(a, b, (a.z - N) / (a.z - b.z)); else if (b.z > N && a.z < N) b = mix(b, a, (b.z - N) / (b.z - a.z));
          vec3 d = b - a; float L = length(d); vec3 u = L > 1e-3 ? d / L : vec3(1., 0., 0.); vec3 mid = mix(a, b, position.x);
          vec3 s = cross(u, L > 1e-3 ? mid : vec3(0., 0., -1.)); s = normalize(s + vec3(0., 1e-5, 0.));
          float w = L > .01 ? min(iK.x, max(.01, -mid.z * .03)) : iK.x; // a beam leaving the player's own gun must not fill the view
          w = max(w, -mid.z * .0011); // and none gets thinner than about a pixel and a half
          vec3 p = mid + u * w * (position.x * 2. - 1.) + s * w * position.y;
          vC = iC; vK = iK; vP = vec3(position.x * (L + 2. * w) - w, position.y * w, L); vK.x = w; gl_Position = projectionMatrix * vec4(p, 1.);
        }`,
      fragmentShader: `varying vec3 vC; varying vec4 vK; varying vec3 vP;
        void main() {
          float r = length(vec2(vP.x - clamp(vP.x, 0., vP.z), vP.y)) / vK.x; if (r > 1.) discard;
          float f = 1. - r, g = f * f, core = smoothstep(.7, .92, f) * (1. - vK.w), k = vK.y * mix(1., vP.z > 0. ? clamp(vP.x / vP.z, 0., 1.) : 1., vK.z);
          vec3 col = mix(vC, vec3(1.), core * .8); float cov = clamp(f * (.35 + .9 * f) + core, 0., 1.) * k;
          gl_FragColor = vec4(col, 1.);
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * cov, cov * mix(.8, 1., max(core, vK.w)));
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.name = 'shotGlow'; scene.add(this.mesh);
  }
  /** w = radius (m), tail 1 = fades out towards `a`, soft 1 = a matte puff (smoke) instead of light. */
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, hex: number, w: number, alpha: number, tail = 0, soft = 0) {
    if (this.n >= MAX || alpha <= 0.01) return; const i = this.n++; C.setHex(hex);
    this.a.set([ax, ay, az], i * 3); this.b.set([bx, by, bz], i * 3); this.c.set([C.r, C.g, C.b], i * 3); this.k.set([w, alpha, tail, soft], i * 4);
  }
  flush() { this.peak = Math.max(this.peak, this.n); this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const n of ['iA', 'iB', 'iC', 'iK']) { const at = this.geo.attributes[n] as THREE.InstancedBufferAttribute; at.clearUpdateRanges(); at.addUpdateRange(0, this.n * at.itemSize); at.needsUpdate = true; } }
}

interface Fly { ox: number; oy: number; oz: number; x0: number; z0: number; y0: number; y1: number; dist: number; blend: number; x: number; y: number; z: number; seen: number; puff: number; /** where its smoke trail has got to */ tx: number; ty: number; tz: number; dx: number; dy: number; dz: number }
interface Beam { a: THREE.Vector3; b: THREE.Vector3; col: number; w: number; life: number; dur: number; mode: 'beam' | 'streak' | 'bolt'; own: boolean }
interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; r0: number; r1: number; col: number; a: number; t: number; dur: number; soft: number }
/** What the scene tells about a shot: scale, ground, muzzle of whoever fired it, and the body it is aimed at. */
export interface ShotWorld {
  S: number; h(x: number, y: number): number;
  /** World position the shot leaves from. */
  muzzle(x: number, y: number): THREE.Vector3 | null;
  /** The first body along the shot (sim px), as distance in metres and height. */
  target(p: { x: number; y: number }, ang: number): { dist: number; y: number } | null;
  bodyY(e: NonNullable<Projectile['o']['homing']>): number;
}

export class ShotFx {
  private glow: Glow; private meshes = new Map<ProjectileKind | 'hand_dart', THREE.InstancedMesh>(); private flying = new Map<Projectile, Fly>();
  private beams: Beam[] = []; private puffs: Puff[] = []; private frame = 0; private t = 0;
  /** Shown this frame / so far, by kind (tests). */
  shown: Record<string, number> = {}; seen: Record<string, number> = {}; bursts = 0; blasts = 0;
  constructor(private scene: THREE.Scene, private low: boolean) { this.glow = new Glow(scene); }
  /** Shared pooled particle system. When connected, tracers and new world muzzle flashes are drawn there. */
  vfx: Vfx3D | null = null;
  onStart: ((p: Projectile, at: THREE.Vector3, toward: THREE.Vector3) => void) | null = null;
  at(p: Projectile): { x: number; y: number; z: number } | undefined { return this.flying.get(p); }
  get count() { return Object.values(this.shown).reduce((a, b) => a + b, 0); }
  get liveBeams() { return this.beams.length; }
  /** t296: no beam or puff of before is left. */
  clear() { this.beams.length = this.puffs.length = 0; }
  get glowPeak() { return this.glow.peak; }
  /** t221: arrows that missed stay where they struck; the oldest goes first. `p` = the point, `d` = the way it flew. */
  stuck: THREE.InstancedMesh | null = null; private stuckN = 0;
  stick(p: THREE.Vector3, d: THREE.Vector3) {
    const N = this.low ? 12 : 32, a = this.mesh('arrow')!; if (!this.stuck) { this.stuck = new THREE.InstancedMesh(a.geometry, a.material, N); this.stuck.count = 0; this.stuck.frustumCulled = false; this.scene.add(this.stuck); }
    D.position.copy(p).addScaledVector(d, -0.42); D.rotation.set(0, -Math.atan2(d.z, d.x), Math.asin(Math.max(-1, Math.min(1, d.y))), 'YZX'); D.scale.setScalar(0.72); D.updateMatrix();
    this.stuck.setMatrixAt(this.stuckN++ % N, D.matrix); this.stuck.count = Math.min(N, this.stuckN); this.stuck.instanceMatrix.needsUpdate = true;
  }
  private mesh(k: ProjectileKind | 'hand_dart') {
    let m = this.meshes.get(k); const make = k === 'hand_dart' ? HAND_DART : MODEL[k]; if (m || !make) return m;
    m = new THREE.InstancedMesh(make(), k === 'magic' || k === 'star' ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0.06 }), 90);
    m.name = 'shot_' + k; m.count = 0; m.frustumCulled = false; this.scene.add(m); this.meshes.set(k, m); return m;
  }
  /** A light from a to b: a steady beam, a tracer that races along the line, or a jagged electric bolt. */
  beam(a: THREE.Vector3, b: THREE.Vector3, col: number, w: number, dur: number, mode: Beam['mode'] = 'beam', own = false) {
    if (this.vfx && mode === 'streak') { this.vfx.tracer(a, b, col, w, dur, true); return; }
    if (this.beams.length > 90) this.beams.shift(); this.beams.push({ a: a.clone(), b: b.clone(), col, w, life: dur, dur, mode, own });
  }
  /** The possessed view moves this weapon's energy beam onto the shared pooled system. */
  dropLastBeam() { this.beams.pop(); }
  private puff(x: number, y: number, z: number, r0: number, r1: number, col: number, a: number, dur: number, soft = 0, v = 0, up = 0) {
    if (this.puffs.length > (this.low ? 260 : 900)) this.puffs.shift(); const q = () => (Math.random() - 0.5) * 2 * v;
    this.puffs.push({ x, y, z, vx: q(), vy: up + Math.abs(q()) * 0.6, vz: q(), r0, r1, col, a, t: 0, dur, soft });
  }
  /** Where something explodes: a flash, rolling fire, smoke and flying embers. r in metres. */
  blast(x: number, y: number, z: number, r: number, fire: boolean, dim = 1, missile = false) {
    if (missile) { // a warhead: a second, bigger ball of fire, dust thrown out along the ground and a column of smoke that stays a while
      const n = this.low ? 5 : 12, R = Math.min(7, r); this.puff(x, y + R * 0.4, z, R * 0.7, R * 1.7, 0xffe2a8, 0.8 * dim, 0.2);
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + Math.random() * 0.4, c = Math.cos(a), s = Math.sin(a); this.puffs.push({ x: x + c * R * 0.4, y: y + 0.3, z: z + s * R * 0.4, vx: c * R * 1.5, vy: 0.5, vz: s * R * 1.5, r0: R * 0.16, r1: R * 0.42, col: 0x8d8172, a: 0.4, t: 0, dur: 0.9 + Math.random() * 0.4, soft: 1 }); }
      for (let i = 0; i < n; i++) this.puff(x + (Math.random() - 0.5) * R * 0.7, y + R * (0.3 + (i / n) * 0.9), z + (Math.random() - 0.5) * R * 0.7, R * 0.3, R * 0.75, i % 3 ? 0x4a443f : 0x746b62, 0.45, 1.5 + Math.random() * 1.1, 1, R * 0.12, R * 0.35);
    }
    this.blasts++; r = Math.min(5, Math.max(0.6, r)); const n = this.low ? 4 : 8;
    this.puff(x, y + r * 0.3, z, r * 0.5, r * 1.15, 0xffd890, 0.9 * dim, 0.14);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + Math.random(), q = r * 0.42; this.puff(x + Math.cos(a) * q, y + r * (0.15 + Math.random() * 0.4), z + Math.sin(a) * q, r * 0.26, r * 0.5, i % 2 ? 0xff5a10 : 0xffa028, 0.85, 0.38 + Math.random() * 0.25, 0.8, r * 0.7, r * 0.5); }
    for (let i = 0; i < n * 0.7; i++) this.puff(x + (Math.random() - 0.5) * r, y + r * (0.4 + Math.random() * 0.4), z + (Math.random() - 0.5) * r, r * 0.25, r * 0.65, fire ? 0x3a3330 : 0x57524c, 0.42, 0.8 + Math.random() * 0.5, 1, r * 0.25, r * 0.6);
    for (let i = 0; i < n * 1.5; i++) this.puff(x, y + 0.3, z, 0.07, 0.02, 0xffc040, 1, 0.35 + Math.random() * 0.35, 0, r * 3.2, r * 1.6);
  }
  update(dt: number, projectiles: readonly Projectile[], w: ShotWorld, onEnd?: (kind: ProjectileKind, x: number, y: number, z: number) => void) {
    const { S } = w, f = ++this.frame, G = this.glow; G.n = 0; this.t += dt; this.shown = {}; for (const m of this.meshes.values()) m.count = 0;
    for (const p of projectiles) {
      if (!p.alive) continue; const k = p.o.kind, L = LOOK[k], sc = p.o.scale ?? 1, px = p.x * S, pz = p.y * S;
      let s = this.flying.get(p);
      if (!s) {
        const x0 = p.origin.x * S, z0 = p.origin.y * S, m = w.muzzle(p.origin.x, p.origin.y), lob = p.o.lob, y0 = m?.y ?? w.h(p.origin.x, p.origin.y) + (k === 'rocket' ? 2.05 : 1.5);
        const tg = lob ? { dist: Math.hypot(lob.tx * S - x0, lob.ty * S - z0), y: w.h(lob.tx, lob.ty) + 0.3 } : w.target(p.origin, Math.atan2(p.vy, p.vx)) ?? { dist: 18, y: w.h(p.origin.x + Math.cos(p.angle) * 18 / S, p.origin.y + Math.sin(p.angle) * 18 / S) + 1.2 };
        s = { ox: m ? m.x - x0 : 0, oy: 0, oz: m ? m.z - z0 : 0, x0, z0, y0, y1: tg.y, dist: Math.max(1, tg.dist), blend: Math.min(9, Math.max(1, tg.dist * 0.7)), x: 0, y: y0, z: 0, seen: f, puff: 0, tx: m?.x ?? x0, ty: y0, tz: m?.z ?? z0, dx: lob?.up ? 0 : Math.cos(p.angle), dy: lob?.up ? 1 : 0, dz: lob?.up ? 0 : Math.sin(p.angle) };
        this.flying.set(p, s); s.x = x0 + s.ox; s.z = z0 + s.oz; this.seen[k] = (this.seen[k] ?? 0) + 1;
        if (this.vfx && this.onStart && !p.fxSplinter && GUN_SHOTS.has(k)) {
          const at = new THREE.Vector3(s.x, y0, s.z);
          this.onStart(p, at, new THREE.Vector3(x0 + Math.cos(p.angle) * 10, tg.y, z0 + Math.sin(p.angle) * 10));
        }
      }
      const run = Math.hypot(px - s.x0, pz - s.z0), q = Math.min(1, run / s.dist), off = Math.max(0, 1 - run / s.blend);
      if (p.o.homing?.alive && k !== 'boomerang') s.y1 = w.bodyY(p.o.homing); else if (k === 'missile' && p.o.mark?.alive) s.y1 = w.bodyY(p.o.mark); // t247: up to a balloon too
      let y = k === 'boomerang' ? s.y0 + (w.h(p.x, p.y) + 1.1 - s.y0) * q : s.y0 + (s.y1 - s.y0) * q + p.height * (p.o.lob?.up ? S : 0.05); // straight from muzzle to body; lobs add their arc, a missile's as high as it is on the map (t247)
      if (run > s.dist) y = Math.max(y, w.h(p.x, p.y) + 0.25);
      if (p.o.hive && run > 1) { const to = p.waiting || !p.o.homing?.alive ? w.h(p.x, p.y) + (p.hover || 1.6) + Math.sin(p.spin * 0.3) * 0.25 : s.y1; y = s.y + (to - s.y) * Math.min(1, dt * (p.waiting ? 2.5 : 6)); } // t216: bees fly level with what they are after, or hover around the hive
      const x = px + s.ox * off, z = pz + s.oz * off, mx = x - s.x, my = y - s.y, mz = z - s.z, ml = Math.hypot(mx, my, mz);
      if (ml > 0.02) { s.dx = mx / ml; s.dy = my / ml; s.dz = mz / ml; }
      s.x = x; s.y = y; s.z = z; s.seen = f; this.shown[k] = (this.shown[k] ?? 0) + 1;
      const mesh = k === 'bee' ? undefined : this.mesh(k === 'dart' && p.o.hit?.src && 'squad' in p.o.hit.src ? 'hand_dart' : k);
      if (mesh && mesh.count < 90) {
        D.position.set(x, y, z); const yaw = -Math.atan2(s.dz, s.dx), pitch = Math.asin(Math.max(-1, Math.min(1, s.dy)));
        if (L.spin === 'flat') D.rotation.set(0.7, p.spin * 1.4, 0, 'YXZ'); else if (L.spin === 'tumble') D.rotation.set(p.spin * 0.25, yaw, -p.spin * 0.55, 'YZX'); else D.rotation.set(L.spin === 'roll' ? p.spin * 0.6 : 0, yaw, pitch, 'YZX');
        D.scale.setScalar(sc); D.updateMatrix(); mesh.setMatrixAt(mesh.count++, D.matrix);
      }
      const len = Math.min(L.len * sc, Math.hypot(x - (s.x0 + s.ox), y - s.y0, z - (s.z0 + s.oz)));
      if (len > 0.1) {
        if (this.vfx && TRACER_SHOTS[k]) this.vfx.flightTracer(p, x, y, z, x - s.dx * len, y - s.dy * len, z - s.dz * len, L.c, L.w * sc * 1.6, L.a);
        else G.add(x - s.dx * len, y - s.dy * len, z - s.dz * len, x, y, z, L.c, L.w * sc, L.a, 1);
      }
      if (L.halo) G.add(x, y, z, x, y, z, L.c, L.halo * sc * (0.92 + Math.sin(this.t * 40 + run) * 0.08), L.a * 0.6);
      if (L.fire && dt > 0 && (s.puff -= dt) <= 0) { s.puff = this.low ? 0.07 : 0.035; this.puff(x - s.dx * 0.4, y - s.dy * 0.4 + 0.1, z - s.dz * 0.4, 0.26 * sc, 0.12, Math.random() < 0.5 ? 0xff5a10 : 0xffb030, 0.85, 0.35, 0.7, 0.6, 0.8); this.puff(x - s.dx * 0.8, y + 0.15, z - s.dz * 0.8, 0.16, 0.5 * sc, 0x4a4440, 0.3, 0.8, 1, 0.3, 0.6); }
      if (L.smoke && dt > 0) { // an unbroken trail of smoke: a puff every metre or so, wider apart on a flight across the map
        const ex = x - s.dx * 1.1, ey = y - s.dy * 1.1, ez = z - s.dz * 1.1, d = Math.hypot(ex - s.tx, ey - s.ty, ez - s.tz), gap = Math.max(this.low ? 1.6 : 0.8, s.dist / (this.low ? 40 : 110)), n = Math.min(16, Math.floor(d / gap)), g = 0.6 + Math.min(1.4, gap * 0.45);
        for (let i = 1; i <= n; i++) { const k = (i * gap) / d; this.puff(s.tx + (ex - s.tx) * k, s.ty + (ey - s.ty) * k, s.tz + (ez - s.tz) * k, 0.3 * g, 1.15 * g, i & 1 ? 0xe6e9ec : 0xc6cbd0, 0.5, (this.low ? 1.1 : 2.2) + Math.random() * 0.6, 1, 0.28, 0.12); }
        if (n) { const k = (n * gap) / d; s.tx += (ex - s.tx) * k; s.ty += (ey - s.ty) * k; s.tz += (ez - s.tz) * k; }
      }
    }
    for (const [p, s] of this.flying) if (s.seen !== f) { // landed (or spent): a splash of its own colour
      this.flying.delete(p); const k = p.o.kind, L = LOOK[k]; if (k === 'bee' || k === 'boomerang') continue;
      if (p.o.lob) { s.x = p.o.lob.tx * w.S; s.z = p.o.lob.ty * w.S; s.y = s.y1; } // it landed between two frames
      this.bursts++; for (let i = 0; i < (this.low ? 2 : 4); i++) this.puff(s.x, s.y, s.z, 0.1, 0.03, L.c, 0.9, 0.22 + Math.random() * 0.15, 0, 3, 1.2);
      this.puff(s.x, s.y, s.z, 0.16, 0.45, L.c, L.halo ? 0.7 : 0.3, 0.13); onEnd?.(k, s.x, s.y, s.z);
    }
    for (const b of this.beams) {
      const u = b.life / b.dur; b.life -= dt; const { a, b: e } = b;
      if (b.mode === 'streak') { // a round in flight: a short hot line that runs from the muzzle to the hit
        const L = a.distanceTo(e), h = Math.min(1, (1 - u) * 1.25 + 0.25), t = Math.max(0, h - Math.min(0.6, 7 / Math.max(1, L)));
        G.add(a.x + (e.x - a.x) * t, a.y + (e.y - a.y) * t, a.z + (e.z - a.z) * t, a.x + (e.x - a.x) * h, a.y + (e.y - a.y) * h, a.z + (e.z - a.z) * h, b.col, b.w, 0.95, 1);
      } else if (b.mode === 'bolt') {
        const n = Math.max(3, Math.min(9, Math.round(a.distanceTo(e) / 1.1))); let x = a.x, y = a.y, z = a.z;
        for (let i = 1; i <= n; i++) { const t = i / n, j = i === n ? 0 : 0.55, X = a.x + (e.x - a.x) * t + (Math.random() - 0.5) * j, Y = a.y + (e.y - a.y) * t + (Math.random() - 0.5) * j, Z = a.z + (e.z - a.z) * t + (Math.random() - 0.5) * j; G.add(x, y, z, X, Y, Z, b.col, b.w, 0.35 + 0.65 * u); x = X; y = Y; z = Z; }
      } else { G.add(a.x, a.y, a.z, e.x, e.y, e.z, b.col, b.w * (0.45 + 0.55 * u), Math.min(1, u * 1.6)); G.add(a.x, a.y, a.z, e.x, e.y, e.z, b.col, b.w * 3, 0.38 * u); }
      if (b.mode !== 'streak') { G.add(e.x, e.y, e.z, e.x, e.y, e.z, b.col, b.w * 3.2 + 0.1, 0.9 * u); if (!b.own) G.add(a.x, a.y, a.z, a.x, a.y, a.z, b.col, b.w * 2 + 0.06, 0.6 * u); }
    }
    this.beams = this.beams.filter((b) => b.life > 0);
    for (const q of this.puffs) { q.t += dt; const u = Math.min(1, q.t / q.dur); q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.soft < 1) q.vy -= 5 * dt; const r = q.r0 + (q.r1 - q.r0) * u; G.add(q.x, q.y, q.z, q.x, q.y, q.z, q.col, r, q.a * (1 - u * u), 0, q.soft); }
    this.puffs = this.puffs.filter((q) => q.t < q.dur);
    for (const m of this.meshes.values()) { m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; }
    G.flush();
  }
}
