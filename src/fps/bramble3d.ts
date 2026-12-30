// Bramblehead in 3D, after the user's paintings: a patched canvas balloon skull on a tail of tangled vines, with three twisted-vine arms, and
// what it makes: walls of stone, planks and vines, balloon bombs, and lanes woven from vines. The skull wears its own painting, rolled out into
// angle x height by art_src/bramble_skin.py (same numbers there: PROF, YAW, PITCH, atlas boxes); everything else is built here.
// The mob is skinned (2 draws + the eye) on plain named bones. Object3D.clone(true) shares a skeleton between clones, so `poseBramble` gives each
// clone its own on first use; until then a clone simply stands in its rest pose. Faces +x, tail tip 0.25 over y = 0.
import { curve as along } from './attackMoves';
import * as THREE from 'three';
import { assetUrl } from '../assetUrl';
import { solidPart } from './glbModels';

type V3 = THREE.Vector3; type UV = [number, number];
type Bind = (p: V3, t: number) => [number, number, number]; // bone a, bone b, share of b
type Tint = (t: number, side: number) => number | [number, number, number];
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, sst = THREE.MathUtils.smoothstep;
const rng = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const curve = (p: V3[], closed = false) => new THREE.CatmullRomCurve3(p, closed, 'centripetal');
interface Strip { x: number; y: number; w: number; h: number; pad?: number } // an atlas box in px, and how far to stay off its edge

/** Triangle soup: grids with smooth normals, tubes, boxes, leaves. */
class Soup {
  pos: number[] = []; nor: number[] = []; uvs: number[] = []; col: number[] = []; si: number[] = []; sw: number[] = []; idx: number[] = [];
  bind: Bind = () => [0, 0, 0];
  constructor(private W: number, private H: number) {}
  uv(x: number, y: number): UV { return [x / this.W, 1 - y / this.H]; }
  vert(p: V3, n: V3, uv: UV, c: number | [number, number, number], t = 0) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uvs.push(uv[0], uv[1]); if (typeof c === 'number') this.col.push(c, c, c); else this.col.push(...c);
    const [a, b, w] = this.bind(p, t); this.si.push(a, b, 0, 0); this.sw.push(1 - w, w, 0, 0); return this.pos.length / 3 - 1;
  }
  /** Rows x columns of points; the outside is on the side of (along a row) x (to the next row). wrap: 1 = closed, first column shared, 2 = closed, last column repeats the first. */
  grid(P: V3[][], uv: (i: number, k: number) => UV, o: { wrap?: 0 | 1 | 2; tint?: (i: number, k: number) => number | [number, number, number]; t?: (i: number) => number } = {}) {
    const R = P.length, C = P[0].length, wrap = o.wrap ?? 0, id: number[][] = [], du = new THREE.Vector3(), dv = new THREE.Vector3(), N: V3[][] = [];
    for (let i = 0; i < R; i++) { N.push([]); for (let k = 0; k < C; k++) {
      const a = wrap === 1 ? (k + C - 1) % C : wrap === 2 && k === 0 ? C - 2 : Math.max(0, k - 1), b = wrap === 1 ? (k + 1) % C : wrap === 2 && k === C - 1 ? 1 : Math.min(C - 1, k + 1);
      du.subVectors(P[i][b], P[i][a]); dv.subVectors(P[Math.min(R - 1, i + 1)][k], P[Math.max(0, i - 1)][k]); const n = new THREE.Vector3().crossVectors(du, dv); if (n.lengthSq() < 1e-14) n.copy(dv).multiplyScalar(i ? 1 : -1); N[i].push(n.normalize());
    } }
    for (let i = 0; i < R; i++) { id.push([]); for (let k = 0; k < C; k++) id[i].push(this.vert(P[i][k], N[i][k], uv(i, k), o.tint?.(i, k) ?? 1, o.t?.(i) ?? 0)); }
    for (let i = 0; i < R - 1; i++) for (let k = 0; k < (wrap === 1 ? C : C - 1); k++) { const a = id[i][k], b = id[i][(k + 1) % C], c = id[i + 1][k], d = id[i + 1][(k + 1) % C]; this.idx.push(a, b, c, b, d, c); }
  }
  /** A vine: a tube along points, its strip of the atlas folded around it (so no seam); past its end (v > 1) the strip runs back again. */
  tube(pts: V3[], r: (t: number) => number, sides: number, s: Strip, o: { v0?: number; v1?: number; closed?: boolean; tint?: Tint } = {}) {
    const n = pts.length, T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), P: V3[][] = [], v0 = o.v0 ?? 0, v1 = o.v1 ?? 1, m = s.pad ?? 3;
    for (let i = 0; i < n; i++) {
      T.subVectors(pts[o.closed ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1)], pts[o.closed ? (i + n - 2) % (n - 1) : Math.max(0, i - 1)]).normalize();
      if (!i) { A.set(0, 1, 0).cross(T); if (A.lengthSq() < 0.02) A.set(0, 0, 1).cross(T); } A.addScaledVector(T, -A.dot(T)).normalize(); B.crossVectors(T, A); const q = r(i / (n - 1)), row: V3[] = [];
      for (let k = 0; k < sides; k++) { const a = (k / sides) * Math.PI * 2; row.push(pts[i].clone().addScaledVector(A, Math.cos(a) * q).addScaledVector(B, Math.sin(a) * q)); } P.push(row);
    }
    this.grid(P, (i, k) => this.uv(s.x + m + (s.w - 2 * m) * (1 - Math.abs(1 - (2 * k) / sides)), s.y + m + (s.h - 2 * m) * (1 - Math.abs(1 - (lerp(v0, v1, i / (n - 1)) % 2)))), { wrap: 1, tint: o.tint && ((i, k) => o.tint!(i / (n - 1), k / sides)), t: (i) => i / (n - 1) });
  }
  quad(a: V3, b: V3, c: V3, d: V3, t: [UV, UV, UV, UV], col: number | [number, number, number] = 1, both = false) { // counter-clockwise seen from outside
    const n = b.clone().sub(a).cross(d.clone().sub(a)).normalize(); for (const s of both ? [1, -1] : [1]) { const m = n.clone().multiplyScalar(s), i = [a, b, c, d].map((p, k) => this.vert(p, m, t[k], col)); if (s > 0) this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]); else this.idx.push(i[0], i[2], i[1], i[0], i[3], i[2]); }
  }
  /** Leaf from its stalk `p` towards `d`, lying against a surface with normal n. `flip`: which of the two painted leaves (their stalk is in another corner). */
  leaf(p: V3, d: V3, n: V3, len: number, s: Strip, flip: boolean, both = false, col = 1) {
    const T = d.clone().normalize(), S = n.clone().cross(T).normalize().multiplyScalar(len * 0.5), tip = p.clone().addScaledVector(T, len).addScaledVector(n, len * 0.1), m = p.clone().addScaledVector(T, len * 0.5).addScaledVector(n, len * 0.22), q = (x: number, y: number) => this.uv(s.x + s.w * x, s.y + s.h * y);
    this.quad(p, m.clone().sub(S), tip, m.clone().add(S), flip ? [q(1, 0), q(1, 1), q(0, 1), q(0, 0)] : [q(0, 1), q(1, 1), q(1, 0), q(0, 0)], col, both);
  }
  geo(skin = false) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (skin) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); } g.setIndex(this.idx); return g;
  }
}
const OLIVE: [number, number, number] = [0.78, 0.8, 0.5], FRESH: [number, number, number] = [0.82, 0.92, 0.5]; // the strands were cut from the lane painting; the mob's own vines are greener
/** n vines twisted around a path: R(t) = how thick the whole rope is. */
function twist(s: Soup, path: THREE.CatmullRomCurve3, R: (t: number) => number, n: number, turns: number, segs: number, sides: number, strips: Strip[], o: { thick?: number; seed?: number; tone?: [number, number, number] } = {}) {
  const r = rng(o.seed ?? 7), F = path.computeFrenetFrames(segs), C = path.getSpacedPoints(segs), th = o.thick ?? 0.56;
  for (let j = 0; j < n; j++) {
    const a0 = (j / n) * Math.PI * 2, wob = r() * 6, pts: V3[] = [], v0 = r() * 0.35, k0 = 0.92 + r() * 0.16, ang = (t: number) => a0 + turns * Math.PI * 2 * t + 0.35 * Math.sin(t * 7 + wob);
    for (let i = 0; i <= segs; i++) { const t = i / segs, a = ang(t), q = R(t) * (1 - th * 0.92) * (1 + 0.12 * Math.sin(t * 11 + wob)); pts.push(C[i].clone().addScaledVector(F.normals[i], Math.cos(a) * q).addScaledVector(F.binormals[i], Math.sin(a) * q)); }
    const at = s.pos.length / 3;
    s.tube(pts, (t) => R(t) * th * k0, sides, strips[j % strips.length], { v0, v1: v0 + 0.65, tint: () => { const k = 0.86 + 0.24 * ((j * 0.37) % 1), c = o.tone ?? OLIVE; return [c[0] * k, c[1] * k, c[2] * k]; } });
    for (let i = 0; i <= segs; i++) for (let k = 0; k < sides; k++) { const v = (at + i * sides + k) * 3, d = Math.hypot(s.pos[v] - C[i].x, s.pos[v + 1] - C[i].y, s.pos[v + 2] - C[i].z) / R(i / segs), f = 0.2 + 0.9 * sst(d, 0.35, 1.02); for (let c = 0; c < 3; c++) s.col[v + c] *= f; } // dark in the creases
  }
}

// ------------------------------------------------------------------ the mob
const U = 1 / 178, YB = 1.846, AX = 254, Y0 = 150, YAW = THREE.MathUtils.degToRad(24), CP = Math.cos(THREE.MathUtils.degToRad(12)), SP = Math.sin(THREE.MathUtils.degToRad(12)); // painting px -> model; height of its line Y0; axis; how the painting looks at the skull
const PROF: [number, number][] = [[9, 0], [11, 14], [16, 28], [24, 37], [33, 43], [40, 45], [43, 43], [50, 46], [54, 53], [62, 56], [67, 54], [69, 54], [73, 62], [80, 74], [95, 88], [115, 95], [135, 96], [155, 93], [175, 86], [195, 74], [215, 58], [235, 38], [246, 20], [250, 0]];
const PH = PROF.map((p) => (Y0 - p[0]) / CP), TOP = PH[0], BOT = PH[PH.length - 1];
const rad = (h: number) => { if (h >= TOP || h <= BOT) return 0; let i = 1; while (PH[i] > h) i++; return lerp(PROF[i - 1][1], PROF[i][1], (PH[i - 1] - h) / (PH[i - 1] - PH[i])); };
const onSkull = (th: number, h: number, out = 0) => { const r = rad(h) + out; return v3(r * Math.cos(th) * U, YB + h * U, -r * Math.sin(th) * U); };
/** Where a painted pixel lies on the skull: [angle, height]. */
const fromPx = (x: number, y: number): UV => { let h = Y0 - y, a = 0; for (let i = 0; i < 14; i++) { const R = Math.max(1, rad(h)); a = Math.asin(clamp((x - AX) / R, -0.995, 0.995)); h = lerp(h, (Y0 - y + R * Math.cos(a) * SP) / CP, 0.8); } return [a - YAW, h]; };
/** How deep the face is pressed in at a point: sockets, nose, mouth (px). */
function dent(th: number, h: number) {
  const a = th + YAW, R = rad(h), c = Math.cos(a); if (c < 0.1) return 0; const x = AX + R * Math.sin(a), y = Y0 - (h * CP - R * c * SP), e = (cx: number, cy: number, rx: number, ry: number) => Math.hypot((x - cx) / rx, (y - cy) / ry), pit = (d: number, deep: number) => deep * (1 - sst(d, 0.62, 1.06)) - 1.8 * Math.exp(-(((d - 1.22) / 0.2) ** 2));
  return pit(e(256.5, 158, 20, 20), 13) + pit(e(320, 157, 15, 18), 11) + pit(e(291, 175, 8, 9), 7) + pit(e(280, 211, 29, 16), 15);
}
const MOB = 1024, VINE: Strip[] = [0, 1, 2, 3].map((i) => ({ x: i * 66, y: 448, w: 64, h: 512 })), CLAW: Strip = { x: 264, y: 448, w: 64, h: 256 }, LEAF: Strip[] = [{ x: 341, y: 617, w: 126, h: 126 }, { x: 341, y: 749, w: 126, h: 126 }], CUFF: Strip = { x: 512, y: 736, w: 160, h: 96 }, RAG: Strip[] = [{ x: 512, y: 448, w: 238, h: 278 }, { x: 762, y: 448, w: 236, h: 278 }];
/** Rest joints. Arms: shoulder, elbow, wrist; 0 = its left (+z), 1 = its right, 2 = the one under the chin. */
const ARMS: V3[][] = [[v3(0.02, 1.6, 0.4), v3(0.12, 1.5, 0.93), v3(0.36, 1.24, 1.24)], [v3(0.02, 1.6, -0.4), v3(0.12, 1.5, -0.93), v3(0.36, 1.24, -1.24)], [v3(0.12, 1.26, 0.16), v3(0.4, 1.04, 0.2), v3(0.76, 1.06, 0)]];
const TAIL = [v3(0, 1.3, 0), v3(-0.06, 1.02, 0.03), v3(-0.19, 0.77, 0.1), v3(-0.35, 0.55, 0.2), v3(-0.45, 0.37, 0.28)], TIP = v3(-0.45, 0.25, 0.3);
/** Per hand: where it points, its sideways axis (claws curl around it); per claw: [angle around the palm, size]. */
const HANDS = ARMS.map((a, i) => { const f = a[2].clone().sub(a[1]).normalize(); f.y -= 0.12; f.normalize(); const s = v3(0, 1, 0).cross(f).normalize(); if (i === 2) s.add(v3(0, 0.5, 0)).addScaledVector(f, -s.dot(f)).normalize(); return { f, s, d: f.clone().cross(s).negate() }; }); // f x s = up, d = palm side
const CLAWS = [[-0.4, 1.12], [0.42, 1.05], [3.3, 1.05]];
const BONES: [string, string, V3][] = [['body', '', v3(0, 1.45, 0)], ['head', 'body', v3(0, 1.35, 0)]];
TAIL.forEach((p, i) => BONES.push([`tail${i}`, i ? `tail${i - 1}` : 'body', p])); for (let i = 0; i < 4; i++) BONES.push([`rag${i}`, 'body', v3(Math.cos((i + 0.5) * 1.5708) * 0.15, 1.32, Math.sin((i + 0.5) * 1.5708) * 0.15)]);
const clawPts = (i: number, k: number): V3[] => { // hook in the palm's frame: out, over, down and back in
  const { f, s, d } = HANDS[i], [a, z] = CLAWS[k], o = ARMS[i][2].clone().addScaledVector(f, 0.05), dir = f.clone().multiplyScalar(Math.cos(a)).addScaledVector(s, Math.sin(a)), hook = k === 2 ? [[0, 0], [0.06, 0.03], [0.1, 0.1], [0.1, 0.17], [0.06, 0.235], [0, 0.27]] : [[0, 0], [0.1, -0.035], [0.19, 0], [0.235, 0.08], [0.225, 0.165], [0.17, 0.235]];
  return hook.map(([x, y]) => o.clone().addScaledVector(dir, x * z).addScaledVector(d, y * z));
};
ARMS.forEach((a, i) => { BONES.push([`arm${i}`, i < 2 ? 'head' : 'body', a[0]], [`fore${i}`, `arm${i}`, a[1]], [`hand${i}`, `fore${i}`, a[2]]); for (let k = 0; k < 3; k++) { const p = clawPts(i, k); BONES.push([`claw${i}${k}`, `hand${i}`, p[0]], [`tip${i}${k}`, `claw${i}${k}`, p[2]]); } });
const EYE = (() => { const [a, h] = fromPx(256.5, 158); return onSkull(a, h, -9); })(); BONES.push(['eye', 'head', EYE]);
const B = (n: string) => BONES.findIndex((b) => b[0] === n);
/** Weights along a chain: [t where the joint is, bone], blended over +-w around it. */
const chain = (k: [number, string][], w: number): Bind => { const id = k.map((q) => B(q[1])); return (_, t) => { let i = 0; while (i < k.length - 1 && t > k[i + 1][0] + w) i++; return i === k.length - 1 ? [id[i], id[i], 0] : [id[i], id[i + 1], sst(t, k[i + 1][0] - w, k[i + 1][0] + w)]; }; };

function mobSoups(): { solid: Soup; cloth: Soup; eye: THREE.BufferGeometry } {
  const eye = new THREE.SphereGeometry(1, 13, 9), s = new Soup(MOB, MOB), c = new Soup(MOB, MOB), on = (n: string): Bind => { const i = B(n); return () => [i, i, 0]; }, rnd = rng(91);
  // skull: fine columns over the face, coarse behind
  const deg: number[] = []; for (let a = -180; a < -56; a += 124 / 6) deg.push(a); for (let a = -56; a < 52; a += 4.5) deg.push(a); for (let a = 52; a <= 180.01; a += 128 / 6) deg.push(a);
  const hs = [...PH.slice(0, 15), 30, 23, 16, 9, 3, -3, -9, -14, -19, -24, -29, -34, -39, -44, -49, -55, -62, -72, -84, -95, BOT].reverse(), th = deg.map((d) => THREE.MathUtils.degToRad(d));
  s.bind = on('head'); s.grid(hs.map((h) => th.map((a) => onSkull(a, h, -Math.min(rad(h) * 0.5, dent(a, h))))), (i, k) => s.uv(clamp(((deg[k] + 180) / 360) * 1024, 2, 1022), clamp(((TOP - hs[i]) / (TOP - BOT)) * 440, 2, 437)), { wrap: 2, tint: (i, k) => (1.16 - 0.2 * sst(-hs[i], 40, 100)) * (1 - 0.88 * sst(dent(th[k], hs[i]), 2, 7)) });
  { // eyeball, looking down its own axis; its painting is seen straight on
    const p = eye.attributes.position, uv = eye.attributes.uv, [a] = fromPx(256.5, 158), f = v3(Math.cos(a), 0.06, -Math.sin(a)).normalize(), r = f.clone().cross(v3(0, 1, 0)).normalize(), u = r.clone().cross(f), q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); let x = q.dot(r), y = q.dot(u); const l = Math.hypot(x, y), m = q.dot(f) < 0.15 ? 0.9 / Math.max(l, 1e-3) : Math.min(1, 0.9 / Math.max(l, 1e-3)); x *= m; y *= m; uv.setXY(i, ...s.uv(340 + (21.5 + x * 18.5) * 3.72, 448 + (21 - y * 18.5) * 3.72)); p.setXYZ(i, q.x * 19 * U, q.y * 19 * U, q.z * 19 * U); }
  }
  for (const [x0, x1, y0, y1] of [[270.5, 279.5, 193, 206.5], [290, 298.5, 192, 206], [300.5, 306, 194, 205], [261.5, 270, 217, 228], [276.5, 285.5, 220, 232], [289, 296.5, 217, 229]]) { // teeth: blocks standing in the gums
    const F = [[x0, y1], [x1, y1], [x1, y0], [x0, y0]].map(([x, y]) => fromPx(x, y)), a = F.map((q) => onSkull(q[0], q[1], -2)), b = F.map((q) => onSkull(q[0], q[1], -11)), t = [s.uv(268, 772), s.uv(324, 772), s.uv(324, 716), s.uv(268, 716)] as [UV, UV, UV, UV];
    s.quad(a[0], a[1], a[2], a[3], t, 1.9); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; s.quad(a[j], a[i], b[i], b[j], t, 1); }
  }
  // vines over the skull: the painted ones raised, more behind; [angle, height] from painted px or given
  const P = (x: number, y: number) => fromPx(x, y), D = (d: number, y: number): UV => [THREE.MathUtils.degToRad(d), (Y0 - y) / CP], vines: [UV[], number][] = [
    [[P(258, 58), P(244, 74), P(241, 96), P(227, 111), P(220, 130), P(218, 158), P(206, 183), P(209, 198), P(213, 210)], 3.6], [[P(250, 24), P(234, 44), P(216, 68), P(195, 90), P(183, 110), P(181, 138)], 3.5], [[P(294, 26), P(300, 50), P(318, 70), D(52, 88), D(60, 112), D(57, 140), D(64, 168), D(58, 198)], 3],
    [[D(150, 14), D(140, 42), D(136, 60), D(140, 84), D(126, 112), D(134, 142), D(118, 172), D(128, 205)], 3.7], [[D(-150, 14), D(-160, 44), D(-166, 62), D(-158, 86), D(-172, 116), D(-160, 148), D(-176, 178), D(-168, 212)], 3.8], [[D(84, 62), D(92, 84), D(82, 108), D(96, 132), D(88, 160)], 3], [[D(-100, 60), D(-112, 84), D(-104, 112), D(-120, 140), D(-112, 172), D(-124, 200)], 3.3]];
  vines.forEach(([pts, r], j) => {
    const q = curve(pts.map(([a, h]) => onSkull(a, h, r * 0.45))).getSpacedPoints(15); s.bind = on('head'); s.tube(q, (t) => r * U * (0.25 + 0.95 * Math.min(1, (1 - t) * 3.5)), 4, VINE[j % 4], { v0: 0.1, v1: 0.9, tint: () => FRESH });
    c.bind = s.bind; for (let i = 2; i < 15; i += 3) { const p = q[i], n = v3(p.x, 0.15, p.z).normalize(), d = v3(0, 1, 0).cross(n).multiplyScalar(rnd() < 0.5 ? 1 : -1).add(v3(0, -0.7 * rnd(), 0)).addScaledVector(n, 0.35); c.leaf(p.clone().addScaledVector(n, 0.01), d, n, 0.095 + rnd() * 0.045, LEAF[i & 1], !!(i & 1)); }
  });
  // arms: three thick vines and a thin one twisted together, a rope cuff (or a coil) at the shoulder, claws
  ARMS.forEach((a, i) => {
    const mid = a[0].clone().lerp(a[1], 0.5).add(v3(0, 0.03, 0)), path = curve([a[0].clone().addScaledVector(v3(0, i < 2 ? 0 : 0.08, i === 0 ? -0.1 : i === 1 ? 0.1 : 0), 1), mid, a[1], a[1].clone().lerp(a[2], 0.55).add(v3(0.02, 0.02, 0)), a[2].clone().addScaledVector(HANDS[i].f, 0.06)]);
    s.bind = chain([[0, `arm${i}`], [i < 2 ? 0.56 : 0.46, `fore${i}`], [0.93, `hand${i}`]], 0.09); const R = (t: number) => lerp(0.13, 0.08, t) * (i === 2 ? 0.95 : 1);
    twist(s, path, R, 4, 1.7, 14, 4, VINE, { seed: 11 + i * 7, thick: 0.52 }); twist(s, path, (t) => R(t) * 1.16, 1, -2.2, 16, 3, [VINE[1]], { seed: 5 + i, thick: 0.2, tone: FRESH });
    const ax = a[1].clone().sub(a[0]).normalize(), e1 = v3(0, 1, 0).cross(ax).normalize(), e2 = ax.clone().cross(e1);
    s.bind = on(i < 2 ? 'head' : `arm${i}`); for (const [d, R0, r0] of i < 2 ? [[0.035, 0.142, 0.042], [0.1, 0.132, 0.036]] : [[0.1, 0.115, 0.036], [0.17, 0.112, 0.03]]) s.tube(Array.from({ length: 11 }, (_, k) => { const q = (k / 10) * Math.PI * 2; return a[0].clone().addScaledVector(ax, d + 0.012 * Math.sin(q * 2)).addScaledVector(e1, Math.cos(q) * R0).addScaledVector(e2, Math.sin(q) * R0); }), () => r0, 4, i < 2 ? CUFF : VINE[3], { closed: true, tint: () => (i < 2 ? 1.15 : FRESH) });
    for (let k = 0; k < 3; k++) { const p = curve(clawPts(i, k)).getSpacedPoints(7); s.bind = chain([[0, `claw${i}${k}`], [0.4, `tip${i}${k}`]], 0.14); s.tube(p, (t) => CLAWS[k][1] * (t < 0.5 ? 0.056 - 0.008 * t : 0.052 * Math.pow(Math.max(0, 1 - (t - 0.5) / 0.5), 0.75) + 0.002), 5, CLAW, { tint: (t) => [0.8 + 0.15 * t, 0.92 + 0.12 * t, 0.52 + 0.2 * t] }); }
    const h = path.getSpacedPoints(20), tn = h[13].clone().sub(h[9]).normalize(); for (const [k, sg] of [[8, 1], [13, -1]]) curl(s, h[k], v3(0, 1, 0).cross(tn).multiplyScalar(sg).add(v3(0, k === 8 ? 0.5 : -0.9, 0)), 0.2, 1.4 * sg, 0.014, chain([[0, k < 11 ? `arm${i}` : `fore${i}`]], 0.1), VINE[1]);
    c.bind = on(`fore${i}`); c.leaf(h[14].clone().add(v3(0, 0.06, 0)), v3(-0.3, 0.7, i ? -0.5 : 0.5), v3(0.3, 0.6, 0.2).normalize(), 0.13, LEAF[1], true); c.bind = on(`arm${i}`); c.leaf(h[6].clone().add(v3(0, 0.09, 0)), v3(0.5, 0.6, 0.1), v3(-0.4, 0.8, 0).normalize(), 0.13, LEAF[0], false);
  });
  // neck, tail
  const spine = curve([v3(0, 1.42, 0), ...TAIL.slice(1), TIP]), tb = chain([[0, 'body'], [0.12, 'tail0'], [0.32, 'tail1'], [0.52, 'tail2'], [0.7, 'tail3'], [0.86, 'tail4']], 0.09), thick = (t: number) => (t < 0.3 ? lerp(0.16, 0.255, sst(t, 0, 0.3)) : lerp(0.255, 0.055, Math.pow((t - 0.3) / 0.7, 0.85)));
  s.bind = tb; s.tube(spine.getSpacedPoints(10), (t) => thick(t) * 0.72, 6, VINE[2], { tint: () => 0.36 }); twist(s, spine, thick, 6, 1.15, 15, 5, VINE, { seed: 3, thick: 0.47 }); twist(s, spine, (t) => thick(t) * 1.1, 2, -1.5, 18, 4, [VINE[1], VINE[3]], { seed: 8, thick: 0.17, tone: FRESH });
  for (let j = 0; j < 9; j++) { // brown roots crowding out from under the chin
    const a = j * 0.698 + 0.2, q = v3(Math.cos(a), 0, Math.sin(a)), z = v3(-q.z, 0, q.x); s.bind = on('body'); s.tube(curve([q.clone().multiplyScalar(0.1).setY(1.44), q.clone().multiplyScalar(0.21).setY(1.35).addScaledVector(z, 0.05), q.clone().multiplyScalar(0.2).setY(1.25).addScaledVector(z, 0.12), q.clone().multiplyScalar(0.27).setY(1.12 - rnd() * 0.1).addScaledVector(z, 0.14)]).getSpacedPoints(5), (t) => 0.036 * (1.05 - t), 3, VINE[j % 4], { tint: () => [0.72, 0.5, 0.42] });
  }
  const sp = spine.getSpacedPoints(24); // tendrils curling off the tail, three toes at its end
  for (let j = 0; j < 11; j++) { const k = 8 + Math.floor(j * 1.4), t = k / 24, a = j * 2.4, d = v3(Math.cos(a) * 0.8 - 0.25, -0.3 + 0.35 * Math.sin(j), Math.sin(a)); curl(s, sp[k].clone().addScaledVector(d.clone().normalize(), thick(t) * 0.75), d, 0.2 + 0.1 * rnd(), j % 2 ? 1.5 : -1.7, 0.017, () => tb(sp[k], t), VINE[j % 4]); if (j % 2) { c.bind = () => tb(sp[k], t); c.leaf(sp[k].clone().addScaledVector(d.clone().normalize(), thick(t)), d, v3(-d.z, 0.5, d.x).normalize(), 0.13, LEAF[j % 4 === 1 ? 0 : 1], j % 4 !== 1); } }
  for (const [x, z, w] of [[-0.18, 0.1, 1.7], [0.06, 0.16, -1.6], [-0.06, -0.12, 1.5]]) curl(s, sp[23], v3(x, -0.05, z), 0.2, w, 0.026, chain([[0, 'tail4']], 0.1), VINE[1]);
  // rags: strips of canvas hanging from the neck, over the top of the tail
  for (let j = 0; j < 8; j++) {
    const a0 = (j / 8) * Math.PI * 2 + 0.38, front = Math.abs(((a0 + Math.PI) % (Math.PI * 2)) - Math.PI) < 0.62, L = (front ? 0.3 : 0.54) + 0.07 * Math.sin(j * 2.3), w = 0.56, g = RAG[j % 2], mir = j % 3 === 1, id = Math.floor((((a0 / (Math.PI * 2)) % 1) + 1) % 1 * 4), rb = B('rag' + id), bb = B('body'), rows: V3[][] = [];
    for (let i = 0; i < 5; i++) { const v = i / 4, y = 1.37 - L * v, r = lerp(0.17, 0.41, Math.pow(v, 0.7)) + (j % 2) * 0.022, x0 = -0.1 * v * v; rows.push(Array.from({ length: 5 }, (_, k) => { const a = a0 + (k / 4 - 0.5) * w * 1.75, q = r + 0.02 * Math.sin(k * 2.6 + j + v * 2) * v; return v3(x0 + Math.cos(a) * q, y - 0.02 * Math.abs(k - 2) * v, Math.sin(a) * q); })); }
    c.bind = (_, t) => [bb, rb, sst(t, 0, 0.75)]; c.grid(rows, (i, k) => c.uv(g.x + g.w * (0.04 + 0.92 * (mir ? k / 4 : 1 - k / 4)), g.y + 2 + (g.h - 4) * (i / 4)), { t: (i) => i / 4, tint: (i) => 0.7 + 0.3 * (i / 4) });
  }
  return { solid: s, cloth: c, eye };
}
/** A tendril: runs out along d, then rolls up. */
function curl(s: Soup, p: V3, d: V3, len: number, roll: number, r: number, bind: Bind, strip: Strip) {
  const T = d.clone().normalize(), N = v3(0, 1, 0).addScaledVector(T, -T.y).normalize(), q = p.clone(), pts = [p.clone()]; let a = -0.3 * roll;
  for (let i = 0; i < 6; i++) { const st = (len / 3.8) * (1 - i * 0.07); q.addScaledVector(T, Math.cos(a) * st).addScaledVector(N, Math.sin(a) * st); pts.push(q.clone()); a += roll * (0.17 + i * 0.15); }
  s.bind = bind; s.tube(pts, (t) => r * (1.08 - t), 3, strip, { v0: 0.2, v1: 0.6, tint: () => FRESH });
}
const load = (f: string) => new THREE.TextureLoader().loadAsync(assetUrl(`assets/v3/${f}.webp`)).then(dress), dress = (t: THREE.Texture) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
let made: Promise<THREE.Group> | null = null;
export const brambleTemplate = (): Promise<THREE.Group> => (made ??= Promise.all([load('bramble_mob'), bombSkin()]).then(([map]) => build(map)));
function build(map: THREE.Texture): THREE.Group {
  const { solid, cloth, eye } = mobSoups(), root = new THREE.Group(), bones = BONES.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; }); root.name = 'bramble';
  BONES.forEach(([, par, p], i) => { const k = par ? B(par) : -1; bones[i].position.copy(p); if (k < 0) root.add(bones[i]); else { bones[i].position.sub(BONES[k][2]); bones[k].add(bones[i]); } });
  root.updateMatrixWorld(true); const sk = new THREE.Skeleton(bones), box = new THREE.Box3(v3(-0.75, 0.2, -1.6), v3(1.15, 2.66, 1.6)), ball = new THREE.Sphere(v3(0.1, 1.5, 0), 2.6);
  const mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.82, metalness: 0.02, envMapIntensity: 0.8 }), rag = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.92, alphaTest: 0.5, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  for (const [g, m, n] of [[solid.geo(true), mat, 'vines'], [cloth.geo(true), rag, 'rags']] as [THREE.BufferGeometry, THREE.Material, string][]) {
    const o = new THREE.SkinnedMesh(g, m); o.name = n; o.castShadow = o.receiveShadow = true; o.bindMode = THREE.DetachedBindMode; o.bind(sk, new THREE.Matrix4()); o.boundingBox = box.clone(); o.boundingSphere = ball.clone(); root.add(o);
  }
  const e = new THREE.Mesh(eye, new THREE.MeshStandardMaterial({ map, roughness: 0.22, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 })); e.name = 'eyeball'; bones[B('eye')].add(e);
  return root;
}

export interface BramblePose { t: number; /** 0..1 how fast it drifts */ go: number; /** 0..1..0 claw swipe */ bite: number; /** 0..1..0 lifting and releasing a balloon */ toss: number; /** 0..1..0 raising both arms to call vines out of the ground */ cast: number; hurt?: number; /** t257: each vine arm's lash, -0.5 drawn back .. 1.4 across */ whip?: readonly [number, number] }
type Nodes = Record<string, THREE.Object3D>;
interface Rig { n: Nodes; bomb: THREE.Mesh | null; toss: number; claw: THREE.Object3D[][]; tip: THREE.Object3D[][]; tail: THREE.Object3D[]; rag: THREE.Object3D[]; arm: THREE.Object3D[]; fore: THREE.Object3D[]; hand: THREE.Object3D[] }
const RIG = new WeakMap<THREE.Object3D, Rig>(), Q = new THREE.Quaternion(), REV = CLAWS.map(([a]) => HANDS.map((h) => h.s.clone().multiplyScalar(Math.cos(a)).addScaledVector(h.f, -Math.sin(a)).normalize())); // the axis each claw opens around
/** First pose of a clone: its own skeleton over its own bones. */
function rig(m: THREE.Object3D): Rig | null {
  const meshes: THREE.SkinnedMesh[] = [], n: Nodes = {}; m.traverse((o) => { if (o.name) n[o.name] ??= o; if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh); }); if (!n.body || !meshes.length) return null;
  const sk = new THREE.Skeleton(BONES.map((b) => n[b[0]] as THREE.Bone), meshes[0].skeleton.boneInverses); for (const o of meshes) { o.skeleton = sk; o.bindMode = THREE.AttachedBindMode; o.updateMatrixWorld(true); }
  m.addEventListener('removed', () => sk.dispose()); // its little bone texture; made again should it come back
  Object.defineProperty(m.userData, 'nodes', { value: n, enumerable: false, configurable: true }); // hidden from the JSON copy that clone() makes of userData
  const L = (p: string, c: number) => Array.from({ length: c }, (_, i) => n[p + i]), r: Rig = { n, bomb: null, toss: 0, claw: [0, 1, 2].map((i) => L('claw' + i, 3)), tip: [0, 1, 2].map((i) => L('tip' + i, 3)), tail: L('tail', 5), rag: L('rag', 4), arm: L('arm', 3), fore: L('fore', 3), hand: L('hand', 3) }; RIG.set(m, r); return r;
}
/** Float, drift, look around, claw, lift a balloon, call vines. */
const WHIP = [[0, 0], [0.035, -0.45], [0.09, 1.45, 1], [0.18, 1.25], [0.55, 0]] as const;
/** t257: one arm lashes across, the other follows; `coil` = drawn back for the next. */
export function brambleWhip(p: number, side: number, coil: number): [number, number] { const f = (late: number) => along(WHIP, p - late) * (1 - coil) - 0.55 * coil, a = f(0), b = f(0.09); return side > 0 ? [a, b] : [b, a]; }
export function poseBramble(m: THREE.Object3D, p: BramblePose): void {
  const r = RIG.get(m) ?? rig(m); if (!r) return; const { n } = r, t = p.t, go = p.go, W = p.whip, bite = W ? Math.max(0, Math.min(1, Math.max(W[0], W[1]))) : p.bite, toss = p.toss, cast = p.cast, hurt = p.hurt ?? 0, sin = Math.sin, br = sin(t * 1.35);
  n.body.position.y = BONES[0][2].y + sin(t * 1.7) * 0.055 + 0.1 * cast + 0.05 * toss; n.body.position.x = 0.22 * bite - 0.12 * hurt; n.body.rotation.set(sin(t * 0.9) * 0.05, 0.22 * sin(bite * 2.4) + 0.05 * sin(t * 0.6), -0.34 * go - 0.22 * bite + 0.16 * cast + 0.05 * toss + 0.24 * hurt + 0.03 * br);
  n.head.rotation.set(0.05 * sin(t * 0.73) - 0.08 * toss + 0.12 * hurt * sin(t * 40), 0.1 * sin(t * 0.47) * (1 - bite), 0.2 * go + 0.1 * bite + 0.12 * cast + 0.1 * toss); // keeps looking ahead while the body leans
  { // eye: holds, then jumps to another spot
    const k = t * 1.1, i = Math.floor(k), f = sst(k - i, 0, 0.12), a = lerp(sin((i - 1) * 12.9), sin(i * 12.9), f), b = lerp(sin((i - 1) * 7.3), sin(i * 7.3), f), hold = 1 - Math.max(bite, cast * 0.6); n.eye.rotation.set(0, -0.12 + a * 0.38 * hold, b * 0.2 * hold - 0.1 * toss);
  }
  for (let i = 0; i < 5; i++) r.tail[i].rotation.set(sin(t * 1.9 - i * 0.85) * (0.06 + 0.035 * i), 0, -0.07 * go + sin(t * 1.4 - i * 0.7 + 1) * 0.05 * (1 + go) - 0.06 * bite + 0.05 * cast + (i > 1 ? 0.08 * go : 0));
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * 1.5708, k = 0.09 * sin(t * 2.3 + i * 1.7) + 0.05 * sin(t * 4.1 + i) + 0.12 * cast; r.rag[i].rotation.set(-Math.sin(a) * k, 0, Math.cos(a) * k - 0.3 * go); }
  for (let i = 0; i < 3; i++) {
    const q = i === 1 ? -1 : 1, w = sin(t * 1.25 + i * 1.9), w2 = sin(t * 1.6 + i * 2.6), T = i === 1 ? toss : 0, C = i < 2 ? cast : 0, back = 0.5 * go;
    if (i < 2) { // up = -q around x, forward = +q around y
      const S = W ? W[i] : i ? bite : bite * 0.75; r.arm[i].rotation.set(-q * (0.07 * w + 0.75 * C + 0.42 * T + 0.3 * S - 0.1 * go), q * (-back + 1.05 * S + 0.15 * C - 0.1 * T + 0.05 * w2), 0);
      r.fore[i].rotation.set(-q * (0.09 * w2 + 0.75 * C + 1.35 * T - 0.35 * S), q * (0.06 * w + 0.55 * S - 0.35 * back - 0.3 * T), 0.35 * T + 0.3 * C); r.hand[i].rotation.set(-q * (0.1 * w - 0.3 * go + 0.25 * C), q * 0.35 * S, 0.12 * w2 + 0.3 * C - 0.3 * S);
    } else { r.arm[2].rotation.set(0.08 * w, 0.1 * w2, 0.1 * w - 0.3 * go + 0.75 * bite + 0.5 * cast - 0.15 * toss); r.fore[2].rotation.set(0, 0.12 * w, 0.12 * w2 - 0.25 * go + 0.2 * bite + 0.4 * cast); r.hand[2].rotation.set(0, 0, 0.14 * w - 0.35 * bite); }
    const open = 0.55 * C + 0.75 * T + (1.9 * bite * (1 - bite) + 0.08 * bite); for (let k = 0; k < 3; k++) { const f = 0.14 * sin(t * 1.8 + i * 2.1 + k * 1.3) - open, X = REV[k][i]; r.claw[i][k].quaternion.setFromAxisAngle(X, f); r.tip[i][k].quaternion.setFromAxisAngle(X, 0.14 * sin(t * 1.8 + i * 2.1 + k * 1.3 - 0.7) - open * 0.8); }
  }
  // the balloon in its raised hand: there while the arm goes up, gone at the top (the game's own bomb takes over)
  const up = toss > 0.04 && toss >= r.toss - 1e-4 && toss < 0.985; if (up && !r.bomb && bombMat) { r.bomb = new THREE.Mesh(bombGeo(), bombMat); r.bomb.name = 'heldBomb'; r.bomb.castShadow = true; r.hand[1].add(r.bomb); const f = new THREE.Mesh(fireGeo(), fireMat!); f.name = 'heldFire'; f.position.set(-0.004, (128 - 33) * BU, 0.014); r.bomb.add(f); }
  if (r.bomb) { r.bomb.visible = up; if (up) { Q.copy(n.body.quaternion).multiply(n.head.quaternion).multiply(r.arm[1].quaternion).multiply(r.fore[1].quaternion).multiply(r.hand[1].quaternion).invert(); const k = 0.8 * sst(toss, 0, 0.35); r.bomb.scale.setScalar(k); r.bomb.children[0].scale.y = 1 + 0.2 * sin(t * 23); r.bomb.quaternion.copy(Q); r.bomb.position.copy(HANDS[1].f).multiplyScalar(0.12); r.bomb.position.add(UP.set(0, 0.6 * k, 0).applyQuaternion(Q)); } } r.toss = toss;
}
const UP = new THREE.Vector3();

// ------------------------------------------------------------------ balloon bomb
const BS = 512, BPROF: [number, number][] = [[56, 22], [64, 34], [74, 41], [88, 46.5], [104, 48.5], [118, 46.5], [130, 41], [142, 32], [152, 22], [160, 11]], BU = 1.1 / 240;
let bombMat: THREE.MeshLambertMaterial | null = null, fireMat: THREE.MeshBasicMaterial | null = null, fireG: THREE.BufferGeometry | null = null, bombTex: Promise<THREE.Texture> | null = null, bombG: THREE.BufferGeometry | null = null;
const bombSkin = () => (bombTex ??= load('bramble_bomb').then((map) => { bombMat = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: 0.5 }); fireMat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide }); return map; }));
/** Two crossed pictures of the flame, standing on the wick's end. */
function fireGeo() {
  if (fireG) return fireG; const f = new Soup(BS, BS), q = [f.uv(249, 507), f.uv(343, 507), f.uv(343, 365), f.uv(249, 365)] as [UV, UV, UV, UV], w = 0.048; for (const a of [0, 1.5708]) { const x = Math.cos(a) * w, z = Math.sin(a) * w; f.quad(v3(-x, -0.03, -z), v3(x, -0.03, z), v3(x, 0.115, z), v3(-x, 0.115, -z), q); } return (fireG = f.geo());
}
/** Centre = middle of its 1.1 m (flame to weight). */
function bombGeo(): THREE.BufferGeometry {
  if (bombG) return bombG; const s = new Soup(BS, BS), y = (px: number) => (128 - px) * BU, ring = (px: number, r: number, n: number, a0 = 0) => Array.from({ length: n }, (_, k) => { const a = a0 + (k / n) * Math.PI * 2; return v3(Math.cos(a) * r * BU, y(px), -Math.sin(a) * r * BU); }), IRON: Strip = { x: 0, y: 296, w: 160, h: 96 }, COLL: Strip = { x: 0, y: 400, w: 160, h: 32 }, ROPE: Strip = { x: 0, y: 440, w: 160, h: 32 }, V: Strip[] = [{ x: 168, y: 296, w: 32, h: 216 }, { x: 208, y: 296, w: 32, h: 216 }], L: Strip[] = [{ x: 248, y: 297, w: 63, h: 62 }, { x: 316, y: 297, w: 63, h: 62 }];
  const lathe = (p: [number, number][], n: number, b: Strip, tint = 1, rep = 2) => { const q = p.slice().reverse(); s.grid(q.map(([py, r]) => { const g = ring(py, r, n); g.push(g[0].clone()); return g; }), (i, k) => s.uv(b.x + 2 + (b.w - 4) * Math.abs((((k / n) * rep * 2 + 1) % 2) - 1), b.y + 2 + ((b.h - 4) * (q[i][0] - p[0][0])) / (q[0][0] - p[0][0])), { wrap: 2, tint: () => tint }); };
  { const q = BPROF.slice().reverse(); s.grid(q.map(([py, r]) => { const g = ring(py, r, 18, -Math.PI / 3); g.push(g[0].clone()); return g; }), (i, k) => s.uv(clamp((k / 18) * 512, 1, 511), 1 + ((q[i][0] - 56) / 104) * 286), { wrap: 2, tint: (i) => lerp(0.95, 1.25, i / 9) }); }
  lathe([[45.5, 16], [47, 17.5], [57, 17.5], [59, 15]], 12, COLL, 1); lathe([[49, 0.1], [47, 15.5]].reverse() as [number, number][], 12, COLL, 0.3); lathe([[202, 0.5], [203, 10], [206, 14], [212, 15.5], [240, 20], [246, 19], [248, 0.5]], 12, IRON, 1);
  s.tube([v3(0, y(50), 0), v3(0.002, y(42), 0), v3(-0.004, y(33), 0.014)], (t) => (3.4 - t) * BU, 5, ROPE, { v0: 0, v1: 1, tint: () => 0.85 }); const loop = (px: number, r: number, w: number, tilt: boolean) => s.tube(Array.from({ length: 13 }, (_, k) => { const a = (k / 12) * Math.PI * 2; return tilt ? v3(0, y(px) + Math.sin(a) * r * BU, Math.cos(a) * r * BU) : v3(Math.cos(a) * r * BU, y(px) + (k % 2) * 0.004, Math.sin(a) * r * BU); }), () => w * BU, 5, ROPE, { closed: true });
  loop(176, 16, 3.6, false); loop(179.5, 15.5, 3, false); loop(201, 7, 2.4, true); s.tube([v3(0, y(158), 0), v3(0, y(178), 0), v3(0, y(196), 0)], () => 2.6 * BU, 5, ROPE);
  for (let j = 0; j < 6; j++) { const a = j * 1.0472 + 0.3, c = Math.cos(a) * BU, d = Math.sin(a) * BU; s.tube([v3(c * 39, y(134), d * 39), v3(c * 28, y(155), d * 28), v3(c * 15.5, y(175), d * 15.5)], () => 1.7 * BU, 3, ROPE); }
  const at = (a: number, px: number, o: number) => { let i = 1; while (BPROF[i][0] < px && i < BPROF.length - 1) i++; const r = (lerp(BPROF[i - 1][1], BPROF[i][1], (px - BPROF[i - 1][0]) / (BPROF[i][0] - BPROF[i - 1][0])) + o) * BU; return v3(Math.cos(a) * r, y(px), -Math.sin(a) * r); };
  for (let j = 0; j < 5; j++) { // vines down the canvas, leaves on them
    const a = j * 1.257 + 0.5, p = Array.from({ length: 9 }, (_, i) => at(a + 0.16 * Math.sin(i * 1.1 + j) + 0.02 * i, 58 + i * 9.5, 1)); s.tube(p, (t) => (2.4 - t) * BU, 4, V[j & 1]);
    for (let i = 1; i < 9; i += 2) { const q = p[i], n = v3(q.x, 0, q.z).normalize(), e = v3(0, 1, 0).cross(n).multiplyScalar(i % 4 === 1 ? 1 : -1).add(v3(0, -0.5, 0)).addScaledVector(n, 0.4); s.leaf(q, e, n, 0.072, L[(i >> 1) & 1], !!((i >> 1) & 1), true); }
  }
  return (bombG = s.geo());
}

// ------------------------------------------------------------------ walls, bombs, lanes
export interface VWall { id: number; x: number; y: number; ang: number; len: number; /** 0..1 */ hp: number; /** 0..1 grown out of the ground */ grow: number; /** seconds since last hit, large = never */ hit: number }
export interface VBomb { id: number; x: number; y: number; /** metres above sea level of its centre */ z: number; /** 0..1, flashes as it is about to blow */ fuse: number }
export interface VRoad { id: number; ax: number; ay: number; bx: number; by: number; w: number; /** seconds left */ t: number; /** seconds since it opened */ age: number }
const WS = 1024, WVINE: Strip[] = [0, 1, 2].map((i) => ({ x: 852 + i * 58, y: 164, w: 52, h: 512 })), WLEAF: Strip[] = [{ x: 649, y: 685, w: 126, h: 126 }, { x: 781, y: 685, w: 126, h: 126 }], WOOD: Strip = { x: 752, y: 496, w: 96, h: 160 }, IRONS: Strip = { x: 648, y: 496, w: 96, h: 160 };
const PT = 1.76, PB = 0.1, HX = 0.8; // plank panel: top, bottom, half length
function box(s: Soup, c: V3, h: V3, bevel: number, face: (n: number, u: number, v: number) => UV, tint = 1, skip = -1) { // faces +x -x +y -y +z -z; a chamfered block (bevel 0 = plain)
  const ax: [V3, V3, V3][] = [[v3(1, 0, 0), v3(0, 0, -1), v3(0, 1, 0)], [v3(-1, 0, 0), v3(0, 0, 1), v3(0, 1, 0)], [v3(0, 1, 0), v3(1, 0, 0), v3(0, 0, -1)], [v3(0, -1, 0), v3(1, 0, 0), v3(0, 0, 1)], [v3(0, 0, 1), v3(1, 0, 0), v3(0, 1, 0)], [v3(0, 0, -1), v3(-1, 0, 0), v3(0, 1, 0)]];
  ax.forEach(([n, a, b], f) => { if (f === skip) return; const g = bevel ? [-1, -0.8, 0.8, 1] : [-1, 1], P = g.map((v) => g.map((u) => { const e = bevel * ((Math.abs(u) === 1 ? 1 : 0) + (Math.abs(v) === 1 ? 1 : 0)); return v3(0, 0, 0).addScaledVector(n, 1).addScaledVector(a, u).addScaledVector(b, v).multiply(h).addScaledVector(n, -e * 0.7).add(c); })); s.grid(P, (i, k) => face(f, g[k] * 0.5 + 0.5, g[i] * 0.5 + 0.5), { tint: () => tint }); });
}
function postGeo(): THREE.BufferGeometry {
  const s = new Soup(WS, WS), stone = (row: number) => (f: number, u: number, v: number) => (f === 2 || f === 3 ? s.uv(856 + u * 160, 4 + (1 - v) * 152) : s.uv(651 + u * 194, row * 164 + 3 + (1 - v) * 154));
  box(s, v3(0, 1.78, 0), v3(0.26, 0.34, 0.26), 0.035, stone(0), 1.05, 3); box(s, v3(0.008, 1.09, 0.005), v3(0.27, 0.345, 0.27), 0.035, stone(1), 1, 3); box(s, v3(0, 0.36, 0), v3(0.31, 0.38, 0.31), 0.04, stone(2), 0.95, 3); box(s, v3(0, -0.53, 0), v3(0.305, 0.5, 0.305), 0, stone(2), 0.7, 3); // the last is its foot, for slopes
  const pts: V3[] = []; for (let i = 0; i <= 26; i++) { const t = i / 26, a = t * 13.2 + 0.6, y = -0.15 + 2.2 * t, w = (y < 0.76 ? 0.34 : 0.29) + 0.02, c = Math.cos(a), d = Math.sin(a), k = w / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(d), 5), 0.2); pts.push(v3(c * k, y, d * k)); } // hugs the square stones
  s.tube(pts, (t) => 0.062 * (1.1 - 0.7 * t), 5, WVINE[1], { tint: () => OLIVE }); s.tube(pts.map((p) => v3(-p.x, p.y * 0.72 + 0.05, p.z)), (t) => 0.044 * (1.1 - 0.75 * t), 4, WVINE[2], { v0: 0.1, v1: 0.9, tint: () => FRESH });
  for (let i = 3; i < 26; i += 3) { const p = pts[i], n = v3(p.x, 0, p.z).normalize(); s.leaf(p, v3(-n.z, i % 2 ? 0.6 : -0.5, n.x).addScaledVector(n, 0.5), n, 0.2, WLEAF[i % 2], i % 2 === 1, true); }
  return s.geo();
}
function bayGeo(broken: boolean): THREE.BufferGeometry { // 2 m from post to post along x
  const s = new Soup(WS, WS), v0 = broken ? 405 : 1, px = (x: number, y: number) => s.uv(1 + ((x + HX) / (2 * HX)) * 638, v0 + clamp((PT - y) / (PT - PB), 0, 1) * 397), wood = (_: number, u: number, v: number) => s.uv(WOOD.x + 4 + u * 88, WOOD.y + 4 + (1 - v) * 150);
  const slab = (x0: number, x1: number, y0: number, y1: number, z: number, tint = 1, back = true) => { s.quad(v3(x0, y0, z), v3(x1, y0, z), v3(x1, y1, z), v3(x0, y1, z), [px(x0, y0), px(x1, y0), px(x1, y1), px(x0, y1)], tint); if (back) s.quad(v3(x1, y0, -z), v3(x0, y0, -z), v3(x0, y1, -z), v3(x1, y1, -z), [px(x1, y0), px(x0, y0), px(x0, y1), px(x1, y1)], tint); };
  const plate = (x0: number, x1: number, y0: number, y1: number, z: number) => box(s, v3((x0 + x1) / 2, (y0 + y1) / 2, 0), v3((x1 - x0) / 2, (y1 - y0) / 2, z), 0, (f, u, v) => (f > 3 ? px(f === 4 ? lerp(x0, x1, u) : lerp(x1, x0, u), lerp(y0, y1, v)) : wood(f, u, v)), 1);
  const X = (u: number) => -HX + u * 2 * HX, Y = (v: number) => PT - v * (PT - PB); // texture share -> place
  if (!broken) { slab(-HX, HX, PB, PT, 0.085); plate(X(0.14), X(0.852), Y(0.258), PT, 0.125); plate(X(0.16), X(0.852), PB, Y(0.742), 0.125); }
  else { for (const z of [0.085, 0.03]) slab(-HX, HX, PB, PT, z, z > 0.05 ? 1 : 0.4); } // layers give the torn edge its thickness
  for (const [a, b, c, d] of broken ? [[0, 0.135, 0, 0.275], [0.872, 1, 0, 0.27], [0.02, 0.16, 0.73, 1], [0.868, 1, 0.725, 1]] : [[0, 0.14, 0, 0.29], [0.852, 1, 0, 0.255], [0.02, 0.16, 0.725, 1], [0.852, 1, 0.725, 1]]) plate(X(a), X(b), Y(d), Y(c), 0.15);
  for (const [x0, x1] of broken ? [[-HX, -0.35], [0.5, HX]] : [[-HX, HX]]) box(s, v3((x0 + x1) / 2, PB - 0.3, 0), v3((x1 - x0) / 2, 0.33, 0.07), 0, wood, 0.55, 2); // planks into the ground, for slopes
  for (const [x, h, tilt] of broken ? [[-0.57, 0.34, 0], [-0.16, 0.42, 0.12], [0.33, 0.38, -0.2], [0.58, 0.36, 0]] : [[-0.57, 0.36, 0], [-0.2, 0.44, 0], [0.18, 0.44, 0], [0.54, 0.36, 0]]) { // iron spikes, an edge to the front
    const r = h * 0.24, top = v3(x + tilt, PT + h, 0), c = [v3(x, PT - 0.03, r), v3(x + r, PT - 0.03, 0), v3(x, PT - 0.03, -r), v3(x - r, PT - 0.03, 0)]; for (let k = 0; k < 4; k++) { const e = k % 2 ? [0.93, 0.48] : [0.48, 0.93], a = c[k], b = c[(k + 1) % 4]; s.quad(a, b, top, top, [s.uv(IRONS.x + IRONS.w * e[0], 652), s.uv(IRONS.x + IRONS.w * e[1], 652), s.uv(IRONS.x + 44, 500), s.uv(IRONS.x + 44, 500)], 1.15); }
  }
  const run = (p: [number, number, number][], r: number, k: number) => { const q = curve(p.map((a) => v3(...a))).getSpacedPoints(16); s.tube(q, (t) => r * (1.15 - 0.55 * t), 5, WVINE[k % 3], { v0: 0.05, v1: 0.95, tint: () => (k === 1 ? OLIVE : FRESH) }); for (let i = 2; i < 16; i += 3) { const z = Math.sign(q[i].z) || 1; s.leaf(q[i], v3(i % 2 ? 0.7 : -0.6, i % 4 < 2 ? 0.8 : -0.7, 0.35 * z), v3(0, 0.15, z).normalize(), 0.19, WLEAF[i % 2], i % 2 === 1, true); } };
  if (broken) { run([[-0.85, 0.05, 0.2], [-0.66, 0.6, 0.17], [-0.7, 1.15, 0.18], [-0.48, 1.62, 0.17], [-0.3, 1.84, 0.05], [-0.2, 1.6, -0.14], [-0.26, 1.25, -0.16]], 0.045, 1); run([[0.85, 0.0, -0.2], [0.66, 0.5, -0.17], [0.74, 1.1, -0.17], [0.58, 1.7, -0.14], [0.46, 1.84, 0.05], [0.42, 1.5, 0.17], [0.48, 1.05, 0.19]], 0.042, 0); }
  else { run([[-0.9, 0.0, 0.22], [-0.55, 0.42, 0.18], [-0.35, 0.95, 0.15], [0.05, 1.1, 0.14], [0.3, 1.5, 0.19], [0.62, 1.68, 0.2], [0.85, 2.0, 0.24]], 0.062, 1); run([[0.88, 0.05, 0.25], [0.5, 0.25, 0.19], [0.12, 0.62, 0.15], [-0.2, 0.7, 0.15], [-0.42, 1.2, 0.15], [-0.6, 1.72, 0.18], [-0.42, 1.88, 0.02], [-0.3, 1.6, -0.17]], 0.05, 2); run([[-0.9, 1.5, 0.24], [-0.5, 1.5, 0.19], [-0.1, 1.72, 0.19], [0.2, 1.9, 0.05], [0.36, 1.62, 0.18], [0.5, 1.0, 0.16], [0.4, 0.55, 0.16], [0.62, 0.2, 0.2]], 0.042, 0); run([[0.9, 0.0, -0.22], [0.55, 0.5, -0.18], [0.2, 0.9, -0.15], [-0.15, 1.05, -0.15], [-0.4, 1.55, -0.19], [-0.86, 1.95, -0.24]], 0.06, 1); }
  return s.geo();
}
function shieldGeo(): THREE.BufferGeometry { // a barrel-shaped shell, 1 long, 1 high
  const s = new Soup(1, 1), C = 12, R = 6, side = (z: number) => s.grid(Array.from({ length: R + 1 }, (_, i) => Array.from({ length: C + 1 }, (_, k) => { const u = (k / C - 0.5) * z, v = i / R; return v3(u * (1 - 0.05 * (2 * v - 1) ** 2), v, z * (0.3 + 0.3 * Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 4)) * (1 - 0.5 * (2 * u) ** 4))); })), (i, k) => [k / C, i / R]); side(1); side(-1); return s.geo();
}
const MAXW = 64, MAXBAY = 128, MAXPOST = 192, MAXB = 40, MAXR = 12;
interface WCache { key: number; n: number; h: Float32Array }
interface Road { id: number; seen: boolean; mat: THREE.Mesh; arr: THREE.Mesh; u: Record<'uGrow' | 'uDie' | 'uT', { value: number }> }
export class Vines3d {
  readonly stats = { walls: 0, bombs: 0, roads: 0 };
  private post!: THREE.InstancedMesh; private bay!: THREE.InstancedMesh; private bust!: THREE.InstancedMesh; private glow!: THREE.InstancedMesh; private ball: THREE.InstancedMesh | null = null; private fire: THREE.InstancedMesh | null = null;
  private roads: Road[] = []; private cache = new Map<number, WCache>(); private dead = false; private m = new THREE.Matrix4(); private o = new THREE.Object3D(); private c = new THREE.Color(); private px = new Float32Array(MAXPOST * 5); private fade!: THREE.InstancedBufferAttribute; private T: Record<'wall' | 'shield' | 'road' | 'arrow', THREE.Texture>;
  constructor(private scene: THREE.Scene) {
    const tx = (f: string) => dress(new THREE.TextureLoader().load(assetUrl(`assets/v3/bramble_${f}.webp`))); this.T = { wall: tx('wall'), shield: tx('shield'), road: tx('road'), arrow: tx('arrow') }; this.T.road.wrapS = this.T.road.wrapT = this.T.shield.wrapS = THREE.RepeatWrapping;
    const wall = new THREE.MeshLambertMaterial({ map: this.T.wall, vertexColors: true, alphaTest: 0.5 }); wall.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += sampledDiffuseColor.rgb * smoothstep(0.3, 0.6, sampledDiffuseColor.r - 1.1 * sampledDiffuseColor.g - sampledDiffuseColor.b) * 1.6;'); }; // embers in the broken planks
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, tint: boolean, shade = true) => { const q = new THREE.InstancedMesh(g, m, n); q.count = 0; q.visible = false; q.frustumCulled = false; q.castShadow = q.receiveShadow = shade; q.name = 'bramble'; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (tint) q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); scene.add(q); return q; };
    this.post = inst(postGeo(), wall, MAXPOST, true); this.bay = inst(bayGeo(false), wall, MAXBAY, true); this.bust = inst(bayGeo(true), wall, MAXBAY, true);
    const net = new THREE.MeshBasicMaterial({ map: this.T.shield, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), sg = shieldGeo(); this.fade = new THREE.InstancedBufferAttribute(new Float32Array(MAXW * 3), 3); sg.setAttribute('aFade', this.fade); // opacity, share of the picture used, where it starts
    net.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFade; varying float vFade;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvFade = aFade.x; vMapUv.x = vMapUv.x * aFade.y + aFade.z;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFade;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vFade; diffuseColor.rgb *= vec3(1.0, 1.35, 0.85);'); };
    this.glow = inst(sg, net, MAXW, false, false); this.glow.renderOrder = 3;
    void bombSkin().then(() => { if (this.dead) return; this.ball = inst(bombGeo(), bombMat!, MAXB, true); void solidPart('vine_bomb').then((q) => { if (!q || this.dead) return; const old = this.ball!; this.ball = inst(q.geometry, q.material, MAXB, true); this.scene.remove(old); old.dispose(); }); this.fire = inst(fireGeo(), fireMat!, MAXB, false, false); });
  }
  sync(walls: VWall[], bombs: VBomb[], roads: VRoad[], S: number, time: number, h: (x: number, y: number) => number): void {
    this.syncWalls(walls, S, time, h); this.syncBombs(bombs, S, time); this.syncRoads(roads, S, time, h);
    this.stats.walls = Math.min(MAXW, walls.length); this.stats.bombs = Math.min(MAXB, bombs.length); this.stats.roads = Math.min(MAXR, roads.length);
  }
  private show(q: THREE.InstancedMesh, n: number) { q.count = n; q.visible = n > 0; if (n) { q.instanceMatrix.needsUpdate = true; if (q.instanceColor) q.instanceColor.needsUpdate = true; } }
  private syncWalls(walls: VWall[], S: number, time: number, h: (x: number, y: number) => number) {
    let nb = 0, nx = 0, np = 0, ng = 0; const { m, c, px } = this;
    for (let i = 0; i < walls.length && i < MAXW; i++) {
      const w = walls[i], ux = Math.cos(w.ang), uy = Math.sin(w.ang), n = Math.max(1, Math.round((w.len * S) / 2)), key = w.x * 7.13 + w.y * 131.7 + w.ang * 977 + w.len * 0.37; let k = this.cache.get(w.id);
      if (!k || k.key !== key || k.n !== n) { k = { key, n, h: new Float32Array(n + 1) }; for (let j = 0; j <= n; j++) { const d = (j / n - 0.5) * w.len; k.h[j] = h(w.x + ux * d, w.y + uy * d); } this.cache.set(w.id, k); }
      const L = (w.len * S) / n, ox = w.x * S - ux * w.len * S * 0.5, oz = w.y * S - uy * w.len * S * 0.5, shake = w.hit < 0.35 ? Math.sin(w.hit * 70) * (0.35 - w.hit) * 0.14 : 0, low = w.hp < 0.5, tone = low ? 0.82 : 1;
      for (let j = 0; j <= n; j++) {
        const x = ox + ux * L * j, z = oz + uy * L * j, y = k.h[j], up = sst(w.grow, 0, 0.75); let q = 0; for (; q < np; q++) if (Math.abs(px[q * 5] - x) < 0.45 && Math.abs(px[q * 5 + 2] - z) < 0.45) break; // neighbours share a post
        if (q < np) { px[q * 5 + 3] = Math.max(px[q * 5 + 3], up); px[q * 5 + 4] = Math.max(px[q * 5 + 4], tone); } else if (np < MAXPOST) { px[q * 5] = x; px[q * 5 + 1] = y; px[q * 5 + 2] = z; px[q * 5 + 3] = up; px[q * 5 + 4] = tone; m.set(ux, 0, -uy, 0, 0, 1, 0, 0, uy, 0, ux, 0, 0, 0, 0, 1); this.post.setMatrixAt(q, m); np++; }
        if (j === n) break; const g = sst(w.grow, 0.2, 1), dh = k.h[j + 1] - y, Q = low ? this.bust : this.bay, at = low ? nx : nb; if (at >= MAXBAY) continue; low ? nx++ : nb++;
        m.set((ux * L) / 2, shake * -uy, -uy, x + (ux * L) / 2, dh / 2, 1, 0, y + dh / 2 - (1 - g) * 2.7, (uy * L) / 2, shake * ux, ux, z + (uy * L) / 2, 0, 0, 0, 1); Q.setMatrixAt(at, m); Q.setColorAt(at, c.setScalar(0.94 + 0.06 * Math.sin(w.id * 7 + j * 2.1)));
      }
      if (w.hit < 0.35 && w.grow > 0.3) { // the net: flashes up, flickers, dies
        const y0 = k.h[0], dh = k.h[n] - y0, W = w.len * S + 0.5, f = (1 - w.hit / 0.35) * (0.72 + 0.28 * Math.sin(time * 90 + w.id)); m.set(ux * W, 0, -uy, w.x * S, dh, 2.75 * w.grow, 0, y0 + dh / 2 - 0.15, uy * W, 0, ux, w.y * S, 0, 0, 0, 1); this.glow.setMatrixAt(ng, m); const sh = Math.min(1, W / 7); this.fade.setXYZ(ng++, Math.min(1, f * 1.15), sh, (w.id * 0.37) % 1);
      }
    }
    for (let q = 0; q < np; q++) { this.post.getMatrixAt(q, m); m.setPosition(px[q * 5], px[q * 5 + 1] - (1 - px[q * 5 + 3]) * 2.7, px[q * 5 + 2]); this.post.setMatrixAt(q, m); this.post.setColorAt(q, c.setScalar(px[q * 5 + 4])); }
    this.show(this.post, np); this.show(this.bay, nb); this.show(this.bust, nx); this.show(this.glow, ng); if (ng) this.fade.needsUpdate = true;
    if (this.cache.size > walls.length + 32) for (const id of this.cache.keys()) if (!walls.some((w) => w.id === id)) this.cache.delete(id);
  }
  private syncBombs(bombs: VBomb[], S: number, time: number) {
    if (!this.ball || !this.fire) return; const { o } = this; let n = 0;
    for (; n < bombs.length && n < MAXB; n++) {
      const b = bombs[n], a = time * 1.7 + b.id * 2.4, hot = clamp(b.fuse, 0, 1), beat = hot > 0 ? hot * (0.5 + 0.5 * Math.sin(time * (10 + 26 * hot))) : 0; o.position.set(b.x * S, b.z + 0.06 * Math.sin(a), b.y * S); o.rotation.set(0.1 * Math.sin(a * 0.8), b.id * 1.3 + 0.25 * Math.sin(a * 0.4), 0.12 * Math.sin(a * 0.9 + 1)); o.scale.setScalar(1 + 0.1 * beat); o.updateMatrix(); this.ball.setMatrixAt(n, o.matrix); this.ball.setColorAt(n, this.c.setRGB(1 + 3.2 * beat, 1 + 0.9 * beat, 1 + 0.6 * beat));
      this.m.makeTranslation(-0.004, (128 - 33) * BU, 0.014); o.matrix.multiply(this.m); const f = 1 + 0.16 * Math.sin(time * 23 + b.id * 5) + 0.7 * hot; this.m.makeScale(1 + 0.3 * hot, f, 1 + 0.3 * hot); o.matrix.multiply(this.m); this.fire.setMatrixAt(n, o.matrix);
    }
    this.show(this.ball, n); this.show(this.fire, n);
  }
  private syncRoads(roads: VRoad[], S: number, time: number, h: (x: number, y: number) => number) {
    for (const r of this.roads) r.seen = false;
    for (let i = 0; i < roads.length && i < MAXR; i++) {
      const w = roads[i]; let r = this.roads.find((q) => q.id === w.id); if (!r) { if (this.roads.length >= MAXR) { const k = this.roads.findIndex((q) => !q.seen && !roads.some((e) => e.id === q.id)); if (k < 0) continue; this.drop(this.roads[k]); this.roads.splice(k, 1); } this.roads.push(r = this.road(w, S, h)); }
      r.seen = true; r.u.uGrow.value = sst(w.age, 0, 0.8); r.u.uDie.value = 1 - clamp(w.t, 0, 1); r.u.uT.value = time;
    }
    for (let k = this.roads.length - 1; k >= 0; k--) if (!this.roads[k].seen) { this.drop(this.roads[k]); this.roads.splice(k, 1); }
  }
  private drop(r: Road) { for (const q of [r.mat, r.arr]) { this.scene.remove(q); q.geometry.dispose(); (q.material as THREE.Material).dispose(); } }
  /** One lane, laid on the ground once: a mat, and on it loose vines and the arrows. `aRun` = metres along it, and share of the half width (mat) or 1 for vines, 0 for arrows. */
  private road(w: VRoad, S: number, h: (x: number, y: number) => number): Road {
    const L = Math.max(0.5, Math.hypot(w.bx - w.ax, w.by - w.ay) * S), W = Math.max(0.6, w.w * S), dx = ((w.bx - w.ax) * S) / L, dz = ((w.by - w.ay) * S) / L, R = rng(w.id * 131 + 17), n = clamp(Math.ceil(L / 1.1), 2, 64);
    // heights sampled once on a coarse grid, read back smoothly
    const HC = 5, H = new Float32Array((n + 1) * HC); for (let i = 0; i <= n; i++) for (let k = 0; k < HC; k++) { const a = (i / n) * L, b = (k / (HC - 1) - 0.5) * W * 1.1; H[i * HC + k] = h(w.ax + (dx * a - dz * b) / S, w.ay + (dz * a + dx * b) / S); }
    const gh = (a: number, b: number) => { const x = clamp((a / L) * n, 0, n - 1e-4), y = clamp((b / (W * 1.1) + 0.5) * (HC - 1), 0, HC - 1 - 1e-4), i = Math.floor(x), k = Math.floor(y), f = x - i, g = y - k; return lerp(lerp(H[i * HC + k], H[i * HC + k + 1], g), lerp(H[(i + 1) * HC + k], H[(i + 1) * HC + k + 1], g), f); }, at = (a: number, b: number, up: number) => v3(w.ax * S + dx * a - dz * b, gh(a, b) + up, w.ay * S + dz * a + dx * b);
    const s = new Soup(1, 1), run: number[] = [], K = [-1, -0.94, -0.6, -0.2, 0.2, 0.6, 0.94, 1];
    { const N = n * 2, P = Array.from({ length: N + 1 }, (_, i) => K.map((k) => at((i / N) * L, k * W * 0.5 * (1 + 0.05 * Math.sin(i * 1.7 + k * 3)), Math.abs(k) === 1 ? -0.06 : 0.05 + 0.05 * (1 - k * k)))); s.grid(P, (i, k) => [(K[k] * W) / 5.2 + 0.5, ((i / N) * L) / 2.6], { tint: (_, k) => (Math.abs(K[k]) > 0.9 ? 0.55 : 0.72) }); for (let i = 0; i <= N; i++) for (const k of K) run.push((i / N) * L, k); }
    const g = s.geo(); g.setAttribute('aRun', new THREE.Float32BufferAttribute(run, 2)); const u = { uGrow: { value: 0 }, uDie: { value: 0 }, uT: { value: 0 } };
    // arrows: the painted one, bent over the ground
    const A = new Soup(640, 512), ar: number[] = [], sz = Math.min(W * 0.92, 5), step = Math.max(sz * 1.12, L / 14), cnt = Math.max(1, Math.floor((L - sz * 0.4) / step)), pad = (L - (cnt - 1) * step) / 2;
    for (let q = 0; q < cnt; q++) { const mid = L < sz ? L / 2 : pad + q * step, G = [-0.5, -0.25, 0, 0.25, 0.5]; A.grid(G.map((a) => G.map((b) => at(mid + a * sz * 0.96, b * sz, 0.17 + 0.09 * (1 - Math.min(1, 2.2 * (a * a + b * b)))))), (i, k) => A.uv(4 + (G[i] + 0.5) * 504, 2 + (0.5 + G[k]) * 508)); for (let i = 0; i < 25; i++) ar.push(mid, 0); }
    const strand = (b0: number, amp: number, fq: number, r: number, tint: number) => { // a loose vine lying on the mat from end to end
      const N = Math.max(4, Math.ceil(L * 1.7)), ph = R() * 6, v0 = R(), k = R() < 0.5 ? 0 : 1; A.tube(Array.from({ length: N + 1 }, (_, i) => { const a = (i / N) * L; return at(a, b0 + amp * Math.sin(a * fq + ph), 0.05 + 0.08 * Math.sin(a * fq * 1.7 + ph * 2)); }), (t) => r * Math.min(1, 0.2 + 8 * Math.min(t, 1 - t)), 5, { x: 516 + k * 62, y: 0, w: 60, h: 512 }, { v0, v1: v0 + L / (r * 24), tint: () => tint }); for (let i = 0; i <= N; i++) for (let q = 0; q < 5; q++) ar.push((i / N) * L, 1);
    };
    for (const e of [-1, 1]) { strand(e * W * 0.46, W * 0.05, 0.9, 0.12, 0.85); strand(e * W * 0.44, W * 0.07, 1.35, 0.085, 1); strand(e * W * 0.49, W * 0.06, 1.8, 0.055, 1.1); } strand(0, W * 0.4, 0.55, 0.07, 0.8); strand(0, W * 0.42, 0.48, 0.06, 0.9);
    const ag = A.geo(); ag.setAttribute('aRun', new THREE.Float32BufferAttribute(ar, 2));
    const mk = (map: THREE.Texture, arrow: boolean) => {
      const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, alphaTest: arrow ? 0.5 : 0, polygonOffset: true, polygonOffsetFactor: arrow ? -4 : -2, polygonOffsetUnits: arrow ? -4 : -2, side: THREE.DoubleSide });
      m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, u, { uL: { value: L }, uDir: { value: new THREE.Vector2(dx, dz) } });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRun; uniform float uT, uDie; uniform vec2 uDir; varying vec2 vRun; varying vec3 vPos;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvRun = aRun; transformed.y -= uDie * ${arrow ? '0.1' : '0.07'}; ${arrow ? 'transformed.xz += (1.0 - aRun.y) * uDir * 0.16 * sin(uT * 3.4 - aRun.x * 0.55);' : ''} vPos = transformed;`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uGrow, uDie, uT, uL; varying vec2 vRun; varying vec3 vPos;\nfloat n2(vec2 p) { return sin(p.x * 3.1 + sin(p.y * 2.3)) * 0.5 + sin(p.y * 4.7 + sin(p.x * 5.9)) * 0.3 + sin((p.x + p.y) * 11.0) * 0.2; }`).replace('#include <map_fragment>', `#include <map_fragment>
          { float k = n2(vPos.xz), front = uGrow * (uL + 1.6) - 0.8; if (vRun.x > front + k * 0.6 || vRun.x < 0.3 + 0.35 * k || vRun.x > uL - 0.3 + 0.35 * k || uDie > 0.55 + 0.42 * k ${arrow ? '|| (vRun.y < 0.5 && vRun.x > front - 0.8)' : '|| abs(vRun.y) > 0.93 + 0.07 * k'}) discard;
            float g = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb = mix(diffuseColor.rgb, g * vec3(1.25, 0.95, 0.6), min(1.0, uDie * 1.6)); }`)
          .replace('#include <emissivemap_fragment>', arrow ? 'float pu = pow(0.5 + 0.5 * sin(uT * 3.4 - vRun.x * 0.55), 3.0) * (1.0 - uDie) * (1.0 - vRun.y); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.75, 1.0, 0.35) * (0.08 * (1.0 - vRun.y) + 0.9 * pu);' : ''); };
      m.customProgramCacheKey = () => (arrow ? 'bramble-arrow' : 'bramble-road'); return m;
    };
    const mesh = (q: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(q, m); o.name = 'bramble'; o.receiveShadow = true; o.frustumCulled = false; this.scene.add(o); return o; };
    return { id: w.id, seen: true, mat: mesh(g, mk(this.T.road, false)), arr: mesh(ag, mk(this.T.arrow, true)), u };
  }
  dispose(): void {
    this.dead = true; for (const r of this.roads) this.drop(r); this.roads = []; this.cache.clear();
    for (const q of [this.post, this.bay, this.bust, this.glow, this.ball, this.fire]) if (q) { this.scene.remove(q); q.dispose(); if (q !== this.ball && q !== this.fire) { q.geometry.dispose(); (q.material as THREE.Material).dispose(); } } // the balloon is shared with the mob's hand
    for (const t of Object.values(this.T)) t.dispose();
  }
}
