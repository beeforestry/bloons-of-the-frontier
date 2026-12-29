// t217: The Weaver in 3D: a jointed figure cut out of its own painting (art_src/weaver_skin.py): a ragged coat over bone legs, long bandaged
// arms with claws, a cracked porcelain mask under a crown of thorns, and six limbs on its back, two or three joints each, that never stop
// feeling around. Built once as named groups (loadGlbClone copies them), posed every frame by `poseWeaver`. Faces +x, feet at y = 0.
import { curve } from './attackMoves';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetUrl } from '../assetUrl';

const W = 763, H = 1086, U = 1 / 330, FOOT = 1052, MID = 400; // the painting in px; model units per px; ground line; body axis
type P3 = [number, number, number]; // px across, px down, model units forward
const at = (p: P3) => new THREE.Vector3(p[2], (FOOT - p[1]) * U, (MID - p[0]) * U);
const uv = (x: number, y: number, sheet = 0): [number, number] => [(Math.min(W - 1, Math.max(1, x)) / W + sheet) / 3, 1 - y / H];

class Shape { // triangle soup of rings
  pos: number[] = []; uvs: number[] = []; idx: number[] = [];
  ring(v: THREE.Vector3[], t: [number, number][]) { const o = this.pos.length / 3; v.forEach((p, i) => { this.pos.push(p.x, p.y, p.z); this.uvs.push(...t[i]); }); return o; }
  skin(a: number, b: number, n: number) { for (let i = 0; i < n - 1; i++) this.idx.push(a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1); }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2)); g.setIndex(this.idx); g.computeVertexNormals(); return g; }
}
/** A limb from a to b (painting px), as wide as it is painted, textured straight from the painting (or from one spot of it: `tex`). Origin = a. */
function bone(a: P3, b: P3, wa: number, wb: number, o: { deep?: number; knob?: number; tex?: [number, number, number, number]; rings?: number } = {}): THREE.BufferGeometry {
  const s = new Shape(), A = at(a), d = at(b).sub(A), n = 9, R = o.rings ?? 5, dir = d.clone().normalize(), side = new THREE.Vector3(1, 0, 0).cross(dir); if (side.lengthSq() < 0.05) side.set(0, 0, 1); side.normalize(); const deep = new THREE.Vector3().crossVectors(dir, side).normalize(); let last = -1;
  for (let i = -1; i <= R + 1; i++) { // a closed, rounded end on both sides so joints never open up
    const t = Math.min(1, Math.max(0, i / R)), over = i < 0 ? -1 : i > R ? 1 : 0, w = (wa + (wb - wa) * t) * (1 + (o.knob ?? 0) * Math.pow(Math.abs(t - 0.5) * 2, 4)) * (over ? 0.15 : 1), c = d.clone().multiplyScalar(t).addScaledVector(dir, over * w * U * 4), vs: THREE.Vector3[] = [], ts: [number, number][] = [];
    for (let k = 0; k < n; k++) {
      const q = (k / (n - 1)) * Math.PI * 2, cs = Math.cos(q), sn = Math.sin(q); vs.push(c.clone().addScaledVector(side, cs * w * U).addScaledVector(deep, sn * w * U * (o.deep ?? 1)));
      ts.push(o.tex ? uv(o.tex[0] + (o.tex[2] - o.tex[0]) * (cs * 0.5 + 0.5), o.tex[1] + (o.tex[3] - o.tex[1]) * t) : uv(a[0] + (b[0] - a[0]) * t - side.z * cs * w * 0.62, a[1] + (b[1] - a[1]) * t - side.y * cs * w * 0.62));
    }
    const r = s.ring(vs, ts); if (last >= 0) s.skin(last, r, n); last = r;
  }
  return s.geo();
}
/** Barbed wire hanging between two points. */
function wire(a: P3, b: P3, sag: number): THREE.BufferGeometry {
  const A = at(a), d = at(b).sub(A), c = new THREE.CatmullRomCurve3([0, 0.25, 0.5, 0.75, 1].map((t) => d.clone().multiplyScalar(t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0)))), g = new THREE.TubeGeometry(c, 10, 0.007, 4), u = g.attributes.uv, dark = uv(300, 640);
  for (let i = 0; i < u.count; i++) u.setXY(i, ...dark); return g;
}
/** Branches of the crown and the tangle on its back. */
function twigs(o: P3, n: number, len: number, seed: number, up: THREE.Vector3): THREE.BufferGeometry {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1, parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const p = at(o).add(new THREE.Vector3(r() * 0.05, r() * 0.03, r() * 0.1)), pts = [p.clone()], d = up.clone().add(new THREE.Vector3(r() * 0.9, r() * 0.45, r() * 1.1)).normalize();
    for (let k = 0; k < 4; k++) { p.addScaledVector(d, (len * (0.75 + 0.35 * r())) / 4); d.add(new THREE.Vector3(r() * 0.5, r() * 0.5 + 0.1, r() * 0.5)).normalize(); pts.push(p.clone()); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 7, 0.017, 5), q = g.attributes.position, u = g.attributes.uv, c = new THREE.CatmullRomCurve3(pts);
    for (let v = 0; v < q.count; v++) { const t = u.getX(v), m = c.getPoint(t), k = 1 - 0.85 * t; q.setXYZ(v, m.x + (q.getX(v) - m.x) * k, m.y + (q.getY(v) - m.y) * k, m.z + (q.getZ(v) - m.z) * k); u.setXY(v, ...uv(232 + u.getY(v) * 8, 100 + t * 60)); }
    parts.push(g);
  }
  return mergeGeometries(parts)!;
}
/** The six limbs: joints from the back outwards to the claw, and how thick each joint is painted. */
const LIMBS: { j: P3[]; w: number[] }[] = [
  { j: [[352, 262, -0.3], [264, 198, -0.52], [232, 98, -0.36], [110, 36, 0.05], [3, 106, 0.62]], w: [13, 12, 11, 9, 1] },
  { j: [[350, 282, -0.3], [250, 246, -0.56], [160, 184, -0.4], [46, 248, 0.06], [15, 384, 0.6]], w: [12, 11, 11, 8, 1] },
  { j: [[348, 305, -0.28], [238, 318, -0.5], [156, 326, -0.28], [106, 414, 0.1], [142, 522, 0.56]], w: [11, 10, 9, 8, 1] },
  { j: [[446, 262, -0.3], [524, 216, -0.52], [566, 124, -0.36], [676, 88, 0.05], [762, 160, 0.62]], w: [13, 12, 11, 9, 1] },
  { j: [[448, 282, -0.3], [538, 268, -0.56], [612, 210, -0.4], [720, 280, 0.06], [735, 405, 0.6]], w: [12, 11, 11, 8, 1] },
  { j: [[450, 305, -0.28], [512, 326, -0.5], [590, 342, -0.28], [640, 436, 0.1], [612, 535, 0.56]], w: [11, 10, 9, 8, 1] },
];
const uTime = { value: 0 };
function coat(sheet: number): THREE.BufferGeometry {
  // [row, left, right, forward, back] in px: shoulders, waist, then the skirt flaring out to its rags
  const rows = [[232, 408, 468, 26, 26], [246, 372, 486, 40, 44], [266, 326, 504, 56, 64], [300, 298, 505, 66, 72], [345, 306, 498, 70, 74], [400, 316, 482, 66, 66], [468, 318, 468, 58, 56], [520, 302, 474, 64, 64], [590, 284, 488, 74, 78], [660, 268, 504, 84, 92], [740, 246, 520, 96, 108], [810, 208, 540, 106, 124], [880, 166, 552, 116, 140], [960, 118, 558, 124, 156]], s = new Shape(), n = 17; let last = -1;
  for (const [y, l, r, f, b] of rows) {
    const vs: THREE.Vector3[] = [], ts: [number, number][] = [], cx = (l + r) / 2, hw = (r - l) / 2, in1 = y < 720 ? 0.95 : 1;
    for (let i = 0; i < n; i++) { const q = (i / (n - 1)) * Math.PI, c = Math.cos(q), d = Math.sin(q), x = cx - c * hw; vs.push(at([x, y, 0]).setX((sheet === 1 ? d * f : -d * b) * U)); ts.push(uv(cx - c * hw * in1, y, sheet)); }
    const k = s.ring(vs, ts); if (last >= 0) s.skin(last, k, n); last = k;
  }
  return s.geo();
}
let made: Promise<THREE.Group> | null = null;
export const weaverTemplate = () => (made ??= new THREE.TextureLoader().loadAsync(assetUrl('assets/v3/boss_weaver_skin.webp')).then(build));
function build(map: THREE.Texture): THREE.Group {
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const solid = new THREE.MeshStandardMaterial({ map, roughness: 0.78, metalness: 0.05, envMapIntensity: 0.8 }), cloth = new THREE.MeshStandardMaterial({ map, roughness: 0.92, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.7 }), mask = new THREE.MeshStandardMaterial({ map, roughness: 0.34, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16 });
  cloth.onBeforeCompile = (sh) => { sh.uniforms.uT = uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ float h = 1.0 - smoothstep(0.35, 1.35, position.y); transformed.x += h * h * (sin(uT * 1.9 + position.z * 4.0 + position.y * 2.5) * 0.06 + sin(uT * 3.7 + position.z * 9.0) * 0.02); transformed.z += h * h * sin(uT * 1.5 + position.x * 5.0) * 0.045; }'); };
  cloth.customProgramCacheKey = () => 'weaver-cloth';
  const root = new THREE.Group(), body = new THREE.Group(); body.name = 'body'; root.add(body); root.name = 'weaver';
  const mesh = (g: THREE.BufferGeometry | THREE.BufferGeometry[], m: THREE.Material, to: THREE.Object3D) => { const o = new THREE.Mesh(Array.isArray(g) ? mergeGeometries(g.map((q) => { for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }))! : g, m); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  /** A joint at p (painting px) inside `par`, which sits at `pp`. */
  const joint = (name: string, p: P3, par: THREE.Object3D, pp: P3 | null) => { const g = new THREE.Group(); g.name = name; g.position.copy(at(p)); if (pp) g.position.sub(at(pp)); par.add(g); return g; };
  mesh(coat(1), cloth, body); mesh(coat(2), cloth, body);
  const inner = bone([392, 262, 0], [392, 735, 0], 62, 74, { deep: 0.62, tex: [276, 560, 300, 700] }); inner.translate(...at([392, 262, 0]).toArray()); mesh(inner, solid, body);
  const neck = bone([437, 262, 0], [440, 214, 0.03], 26, 24, { tex: [420, 235, 455, 262] }); neck.translate(...at([437, 262, 0]).toArray()); mesh(neck, solid, body);
  // head: the mask in front, dark behind, crown around it
  const hc: P3 = [441, 178, 0.03], head = joint('head', [438, 232, 0], body, null), off = at(hc).sub(at([438, 232, 0])), half = (front: boolean) => {
    const g = new THREE.SphereGeometry(1, 22, 18, front ? Math.PI / 2 : -Math.PI / 2, Math.PI), p = g.attributes.position, u = g.attributes.uv; // front half faces +x
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), chin = y < 0 ? 1 + y * 0.24 : 1, X = z * 43 * chin; u.setXY(i, ...(front ? uv(hc[0] - X * 0.93 + y * 3, hc[1] - y * 57) : uv(425 + z * 12, 250 + y * 8))); p.setXYZ(i, x * (front ? 40 : 46) * U * chin + (front ? 0.02 * (1 - y * y) : 0), y * 61 * U, (X - y * 3) * U); }
    g.computeVertexNormals(); return g.translate(off.x, off.y, off.z);
  }, probe = new THREE.SphereGeometry(1, 4, 4, Math.PI / 2, Math.PI); probe.computeBoundingBox(); const flip = probe.boundingBox!.max.x < 0.5; // which half three calls +x
  mesh(half(!flip), mask, head).name = 'mask'; mesh(half(flip), solid, head);
  { const band = new THREE.TorusGeometry(43 * U, 0.011, 5, 22).rotateX(Math.PI / 2).scale(0.98, 1, 1), u = band.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, ...uv(232, 120)); band.rotateZ(0.12).translate(off.x - 0.01, off.y + 40 * U, off.z);
    const o0 = at([438, 232, 0]), tw = [twigs([420, 134, -0.02], 9, 0.42, 11, new THREE.Vector3(-0.2, 1, 0.75)), twigs([462, 134, -0.02], 9, 0.42, 23, new THREE.Vector3(-0.2, 1, -0.75)), twigs([441, 130, -0.1], 9, 0.36, 37, new THREE.Vector3(-0.9, 0.9, 0))]; for (const g of tw) g.translate(-o0.x, -o0.y, -o0.z); mesh([band, ...tw], solid, head); }
  for (const a of [0, 0.9, -0.9]) { // the painted crown itself, three leaves of it
    const x0 = 346, x1 = 550, y0 = 0, y1 = 136, g = new THREE.PlaneGeometry(1, 1, 1, 1), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < 4; i++) { const x = p.getX(i) < 0 ? x0 : x1, y = p.getY(i) > 0 ? y0 : y1; u.setXY(i, ...uv(x, y)); const v = at([x, y, 0]).sub(at([438, 232, 0])); p.setXYZ(i, -0.02, v.y, v.z - off.z); }
    g.computeVertexNormals(); g.rotateY(a).translate(0, 0, off.z); mesh(g, cloth, head);
  }
  mesh([twigs([352, 250, -0.2], 9, 0.44, 51, new THREE.Vector3(-0.5, 0.7, 0.9)), twigs([446, 250, -0.2], 9, 0.44, 67, new THREE.Vector3(-0.5, 0.7, -0.9)), twigs([400, 262, -0.24], 7, 0.36, 83, new THREE.Vector3(-1, 0.6, 0))], solid, body);
  // limbs on its back
  LIMBS.forEach((l, i) => { let par: THREE.Object3D = body, pp: P3 | null = null; for (let k = 0; k < 4; k++) { const g = joint(`s${i}_${k}`, l.j[k], par, pp), sg = i < 3 ? 1 : -1, parts = [bone(l.j[k], l.j[k + 1], l.w[k], l.w[k + 1], { knob: k < 3 ? 0.45 : 0, rings: 6 })]; if (k > 0) parts.push(wire(l.j[k], l.j[k + 1], k === 3 ? 0.1 : 0.2)); if (k > 0 && k < 3) parts.push(bone(l.j[k], [l.j[k][0] + sg * 10, l.j[k][1] - 24, l.j[k][2] - 0.06], 6, 0.5, { tex: [226, 110, 238, 170], rings: 2 })); mesh(parts, solid, g); par = g; pp = l.j[k]; } });
  // arms (0 = its right, left in the painting) with four fingers and a thumb each
  const ARMS: { j: P3[]; w: number[]; f: P3[][] }[] = [
    { j: [[318, 296, 0], [234, 440, -0.05], [196, 618, 0.1]], w: [37, 31, 25], f: [[[186, 640, 0.12], [170, 690, 0.18], [186, 748, 0.24], [214, 768, 0.3]], [[194, 645, 0.08], [184, 700, 0.12], [196, 744, 0.18], [214, 738, 0.24]], [[180, 640, 0.05], [164, 690, 0.04], [168, 732, 0.08], [194, 766, 0.14]], [[176, 636, 0], [160, 676, -0.05], [160, 720, -0.04], [172, 752, 0.02]], [[210, 638, 0.12], [226, 660, 0.2], [234, 688, 0.26], [232, 706, 0.3]]] },
    { j: [[486, 296, 0], [536, 470, -0.05], [588, 622, 0.1]], w: [37, 31, 25], f: [[[594, 648, 0.12], [606, 690, 0.18], [596, 728, 0.24], [566, 744, 0.3]], [[588, 650, 0.08], [596, 696, 0.12], [586, 722, 0.18], [546, 716, 0.24]], [[600, 646, 0.05], [616, 694, 0.04], [612, 740, 0.08], [582, 766, 0.14]], [[604, 642, 0], [620, 686, -0.05], [620, 730, -0.04], [610, 764, 0.02]], [[572, 640, 0.12], [562, 664, 0.2], [566, 688, 0.26], [574, 700, 0.3]]] },
  ];
  ARMS.forEach((a, i) => {
    const s = joint(`arm${i}`, a.j[0], body, null), e = joint(`fore${i}`, a.j[1], s, a.j[0]), h = joint(`hand${i}`, a.j[2], e, a.j[1]);
    mesh(bone(a.j[0], a.j[1], a.w[0], a.w[1], { deep: 0.95, rings: 7 }), solid, s); mesh(bone(a.j[1], a.j[2], a.w[1], a.w[2], { deep: 0.95, rings: 8 }), solid, e);
    const o = at(a.j[2]), parts = [bone(a.j[2], [a.j[2][0] + (i ? 6 : -6), 652, 0.08], 22, 17, { deep: 0.6, tex: [186, 632, 214, 660] })];
    for (const f of a.f) for (let k = 0; k < 3; k++) { const g = bone(f[k], f[k + 1], 7 - k * 1.6, k === 2 ? 0.6 : 5.6 - k * 1.6, { knob: 0.3, rings: 3, tex: [172, 672, 180, 730] }); const q = at(f[k]).sub(o); parts.push(g.translate(q.x, q.y, q.z)); } mesh(parts, solid, h);
  });
  // legs: trousers down to a bare knee, bones below, clawed feet pointing ahead
  const LEGS: P3[][] = [[[352, 640, 0], [326, 775, 0.05], [300, 1006, -0.05]], [[438, 640, 0], [462, 775, 0.05], [474, 1006, -0.05]]];
  LEGS.forEach((l, i) => {
    const th = joint(`leg${i}`, l[0], body, null), sh = joint(`shin${i}`, l[1], th, l[0]), ft = joint(`foot${i}`, l[2], sh, l[1]), X = i ? [440, 482] : [298, 338], Y = i ? [442, 456] : [272, 290];
    mesh(bone(l[0], l[1], 42, 25, { deep: 1.05, tex: [X[0], 640, X[1], 772] }), solid, th);
    mesh([bone(l[1], l[2], 20, 11, { knob: 0.3, rings: 8, tex: [i ? 448 : 300, 760, i ? 476 : 328, 830] }), bone([l[1][0] + 7, l[1][1] + 26, -0.02], [l[2][0] + 6, l[2][1] - 20, -0.09], 6, 5, { tex: [Y[0], 880, Y[1], 960] }).translate(...at([l[1][0] + 7, l[1][1] + 26, -0.02]).sub(at(l[1])).toArray())], solid, sh);
    const o = at(l[2]), toe: THREE.BufferGeometry[] = [bone(l[2], [l[2][0], 1036, 0.16], 15, 15, { tex: [Y[0], 985, Y[1], 1010] }), bone(l[2], [l[2][0], 1044, -0.14], 12, 7, { tex: [Y[0], 985, Y[1], 1010] })];
    for (const q of [-1.5, -0.5, 0.5, 1.5]) { const a: P3 = [l[2][0] + q * 7, 1034, 0.12], b: P3 = [l[2][0] + q * 13, 1030, 0.27], c: P3 = [l[2][0] + q * 15, 1050, 0.4]; for (const [m, n, w, w2] of [[a, b, 6.5, 5], [b, c, 5, 0.6]] as [P3, P3, number, number][]) { const v = at(m).sub(o); toe.push(bone(m, n, w, w2, { knob: 0.25, rings: 3, tex: [Y[0], 1010, Y[1], 1040] }).translate(v.x, v.y, v.z)); } }
    mesh(toe, solid, ft);
  });
  return root;
}
export interface WeaverPose { /** walk cycle (rad), how much it walks 0..1 */ ph: number; g: number; run: number; /** seconds */ t: number; /** throwing a web 1..0, biting 0..1 */ cast: number; bite: number }
type Nodes = Record<string, THREE.Object3D>;
/** Walk, breathe, throw, bite. */
export function poseWeaver(m: THREE.Object3D, p: WeaverPose) {
  let n = m.userData.nodes as Nodes | undefined; if (!n) { n = m.userData.nodes = {} as Nodes; m.traverse((o) => { if (o.name) n![o.name] ??= o; }); } if (!n.body) return;
  uTime.value = p.t; const s = Math.sin(p.ph) * p.g, big = 1 + p.run * 0.45, br = Math.sin(p.t * 1.3);
  n.body.position.y = -Math.abs(s) * 0.05 * big - p.g * 0.03; n.body.rotation.set(s * 0.03, 0, -0.05 * p.g - 0.2 * p.run * p.g - 0.28 * p.bite + 0.12 * p.cast);
  n.head.rotation.set(0.1 + Math.sin(p.t * 0.7) * 0.07 + (Math.sin(p.t * 0.31) > 0.93 ? 0.35 : 0), Math.sin(p.t * 0.43) * 0.16, 0.12 * p.g + 0.2 * p.bite);
  for (const i of [0, 1]) {
    const q = i ? -1 : 1, sw = Math.sin(p.ph + (i ? Math.PI : 0)), lift = Math.max(0, Math.cos(p.ph + (i ? Math.PI : 0)));
    n[`leg${i}`].rotation.z = (sw * 0.52 * big + 0.12) * p.g; n[`shin${i}`].rotation.z = -(0.14 + lift * 0.85 * big) * p.g; n[`foot${i}`].rotation.z = (0.1 - sw * 0.3 + lift * 0.3) * p.g;
    n[`arm${i}`].rotation.set(q * (-0.05 - 0.03 * br - 0.22 * p.bite), 0, -sw * 0.36 * big * p.g + 0.06 * br + (i ? 1.55 * p.cast : -0.35 * p.cast) + 1.0 * p.bite); n[`fore${i}`].rotation.z = 0.2 + 0.25 * p.g + (i ? 0.1 * p.cast : 0.5 * p.cast) + 0.55 * p.bite; n[`hand${i}`].rotation.z = 0.12 * br - 0.5 * p.bite;
  }
  for (let i = 0; i < 6; i++) { // back limbs: a slow feeling-around, a scuttling ripple when it moves, all thrown forward for a bite or a web
    const q = i < 3 ? 1 : -1, row = i % 3, f = p.t * (0.9 + row * 0.17) + i * 1.9, w = p.ph * 1 + row * 2.1 + (q > 0 ? 0 : Math.PI), st = Math.max(p.bite, p.cast * 0.6), a = Math.sin(f) * 0.07 + Math.sin(w) * 0.13 * p.g, b = Math.cos(f * 1.3) * 0.08 + Math.cos(w) * 0.16 * p.g;
    n[`s${i}_0`].rotation.set(q * (a * 0.7 - st * 0.12), q * (0.12 * p.run * p.g - 0.35 * st + b * 0.3), 0); n[`s${i}_1`].rotation.set(q * (b - 0.1 * st), q * -0.4 * st, 0); n[`s${i}_2`].rotation.set(q * (a * 1.2 + 0.1 * st), q * (b * 0.6 - 0.35 * st), 0); n[`s${i}_3`].rotation.set(q * (b * 1.3 - 0.25 * st), q * a, 0);
  }
}

// ------------------------------------------------------------------ t257 its blows
/** Arms raised, slashed down, back: the leading claw first, the other a tenth of a second later. */
const SLASH = [[0, 0], [0.045, 2.3], [0.115, 0.85, 1], [0.24, 0.95], [0.5, 0]] as const, FLING = [[0, 0], [0.05, -0.8], [0.12, 1.1, 1], [0.3, 0.5], [0.55, 0]] as const, LOOM = [[-0.45, 0], [-0.05, 2.3], [0, 2.5], [0.42, 2.4], [0.6, 0.5, 1], [0.9, 0]] as const, BACK = [[0, 0], [0.06, 1], [0.26, 0.8], [0.5, 0]] as const, RUSH = [[0, 0], [0.12, 1], [1, 1], [1.35, 0]] as const, OPEN = [[-0.45, 0], [0, 1], [0.45, 1], [0.8, 0]] as const;
/** Adds an attack on top of `poseWeaver`. p = seconds after the blow began to land, coil = drawn back for the next one. */
export function weaverStrike(m: THREE.Object3D, k: string, p: number, side: number, coil: number) {
  const n = m.userData.nodes as Nodes | undefined; if (!n?.body) return; const lead = side > 0 ? 0 : 1; let back = 0;
  for (const i of [0, 1]) {
    const q = i ? -1 : 1, late = i === lead ? 0 : 0.1; let z = 0, x = 0;
    if (k === 'feed') { z = curve(SLASH, p - late); x = -0.25 * z; if (coil > 0) z = z * (1 - coil) + (i === lead ? 1 : 1.7) * coil; } else if (k === 'web') { z = i ? curve(FLING, p) * 0.5 : 0; } else if (k === 'storm') { z = curve(LOOM, p); x = -0.28 * z; }
    if (!z && !x) continue; n[`arm${i}`].rotation.z += z; n[`arm${i}`].rotation.x += q * x * 0.6; n[`fore${i}`].rotation.z += 0.32 * z; n[`hand${i}`].rotation.z -= 0.22 * z;
  }
  if (k === 'skitter') { const g = curve(RUSH, p); n.body.rotation.z -= 0.42 * g; n.head.rotation.z += 0.34 * g; for (const i of [0, 1]) { n[`arm${i}`].rotation.z -= 0.7 * g; n[`arm${i}`].rotation.x += (i ? -1 : 1) * -0.3 * g; } for (let i = 0; i < 6; i++) { const q = i < 3 ? 1 : -1, w = Math.sin(p * 34 + (i % 3) * 2.1 + (q > 0 ? 0 : Math.PI)) * g; n[`s${i}_0`].rotation.y += q * (0.55 * g + 0.35 * w); n[`s${i}_1`].rotation.x += q * 0.4 * w; n[`s${i}_2`].rotation.y += q * 0.3 * g; } } // down low, her back limbs scuttling
  if (k === 'feed') { back = curve(BACK, p); n.body.rotation.z -= 0.26 * back; n.body.rotation.y += side * 0.3 * back; n.head.rotation.z += 0.24 * back; } else if (k === 'web') { back = curve(BACK, p) * 0.7; n.body.rotation.y -= 0.24 * back; } else if (k === 'storm') { back = curve(OPEN, p); n.body.rotation.z += 0.16 * back; }
  if (back) for (let i = 0; i < 6; i++) { const q = i < 3 ? 1 : -1, o = k === 'storm' ? -1.1 : 1; n[`s${i}_0`].rotation.y -= q * 0.35 * back * o; n[`s${i}_1`].rotation.x -= q * 0.3 * back; n[`s${i}_2`].rotation.y -= q * 0.4 * back * o; n[`s${i}_3`].rotation.x -= q * 0.3 * back; }
}
