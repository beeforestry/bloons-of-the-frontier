// t141: seeded procedural trees for first person (El Morro + Isla de Cabras).
// Every tree is grown by code from a seed: trunk -> branches -> twigs -> leaf cards (palms: a curved ringed trunk and
// arching V-folded fronds). The branching scheme (sections with gnarl / twist / growth force, child branches spread
// radially at a set angle, crossed leaf cards on the last level) follows ez-tree by Daniel Greenheck (MIT,
// https://github.com/dgreenheck/ez-tree), re-written here in a compact form; ez-tree's own textures are NOT used.
// Leaf, frond, needle and palm-bark textures are drawn at runtime on a canvas (original, CC0); the broadleaf bark is
// the existing Poly Haven "Bark Brown 01" (CC0) in public/assets/tex. Each kind has a handful of seeds (shape variants);
// every instance also gets its own yaw, width and tint, so neighbours never look alike. The far LOD is the SAME seed
// grown with fewer segments and without the finest twig level (bigger leaf cards), so the silhouette doesn't pop.
import * as THREE from 'three';
import { assetUrl } from '../assetUrl';

export type ProcKind = 'palm' | 'palmb' | 'oak' | 'jungle' | 'pine' | 'dead';
export type ProcPart = 'bark' | 'leaf';
export interface ProcTree { bark: THREE.BufferGeometry; leaf: THREE.BufferGeometry | null }

/** Small, fast seeded RNG (mulberry32): rnd(max, min). */
function rng(seed: number) {
  let s = (seed >>> 0) || 1;
  return (a = 1, b = 0) => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return b + (a - b) * (((t ^ (t >>> 14)) >>> 0) / 4294967296); };
}
export const hash2 = (a: number, b: number) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0); };

class Geo {
  p: number[] = []; n: number[] = []; uv: number[] = []; ix: number[] = [];
  get count() { return this.p.length / 3; }
  v(x: THREE.Vector3, nn: THREE.Vector3, u: number, w: number) { this.p.push(x.x, x.y, x.z); this.n.push(nn.x, nn.y, nn.z); this.uv.push(u, w); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.ix); return g;
  }
}

// ------------------------------------------------------------------ branching trees (ez-tree style)
interface BP {
  levels: number; children: number[]; angle: number[]; length: number[]; radius: number[]; sections: number[]; segments: number[];
  start: number[]; taper: number[]; twist: number[]; gnarl: number[]; force: number; evergreen?: boolean; ratio: number;
  leaves: { count: number; start: number; size: number; angle: number } | null;
}
const P: Record<'oak' | 'jungle' | 'pine' | 'dead', BP> = {
  // wide, spreading Caribbean shade tree (lawns, Morro esplanade scrub trees)
  oak: { levels: 3, children: [7, 4, 3], angle: [0, 62, 48, 40], length: [13, 12, 6.5, 3.2], radius: [1.05, 0.62, 0.6, 0.65], sections: [7, 5, 3, 2], segments: [8, 6, 4, 3],
    start: [0, 0.42, 0.2, 0.25], taper: [0.65, 0.55, 0.6, 0.7], twist: [0.08, 0.15, 0, 0], gnarl: [0.03, 0.12, 0.16, 0.12], force: 0.004, ratio: 1.1,
    leaves: { count: 6, start: 0.12, size: 5.2, angle: 38 } },
  // taller, denser jungle / detailed tree
  jungle: { levels: 3, children: [6, 4, 3], angle: [0, 48, 46, 38], length: [22, 10, 5.5, 3], radius: [1.0, 0.55, 0.6, 0.65], sections: [8, 5, 3, 2], segments: [8, 6, 4, 3],
    start: [0, 0.5, 0.2, 0.25], taper: [0.7, 0.55, 0.6, 0.7], twist: [0.1, 0.2, 0, 0], gnarl: [0.025, 0.1, 0.14, 0.1], force: 0.006, ratio: 0.78,
    leaves: { count: 6, start: 0.1, size: 5.2, angle: 42 } },
  // conifer (Morro / Cabras rarely use it; kept for completeness)
  pine: { levels: 2, children: [26, 5], angle: [0, 78, 40], length: [30, 10, 3.2], radius: [0.9, 0.45, 0.6], sections: [10, 3, 2], segments: [7, 4, 3],
    start: [0, 0.16, 0.2], taper: [1, 0.7, 0.7], twist: [0, 0, 0], gnarl: [0.01, 0.05, 0.08], force: -0.002, evergreen: true, ratio: 0.6,
    leaves: { count: 5, start: 0.1, size: 3.4, angle: 30 } },
  // burnt / dead: gnarly, leafless
  dead: { levels: 3, children: [5, 3, 3], angle: [0, 50, 46, 40], length: [16, 9, 5, 2.6], radius: [1.0, 0.55, 0.55, 0.6], sections: [8, 5, 3, 2], segments: [8, 5, 4, 3],
    start: [0, 0.35, 0.2, 0.25], taper: [0.7, 0.6, 0.65, 0.8], twist: [0.15, 0.2, 0.1, 0], gnarl: [0.06, 0.22, 0.28, 0.3], force: 0.002, ratio: 0.75, leaves: null },
};
type Sec = { o: THREE.Vector3; q: THREE.Quaternion; r: number };
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

function grow(kind: keyof typeof P, seed: number, lod: number): { bark: Geo; leaf: Geo | null } {
  const bp = P[kind], bark = new Geo(), leaf = bp.leaves ? new Geo() : null;
  const top = lod ? bp.levels - 1 : bp.levels; // far LOD: no finest twig level, leaves go one level up (bigger cards)
  const qForce = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(0, 1, 0));
  const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), v = new THREE.Vector3(), nn = new THREE.Vector3();
  const queue: { o: THREE.Vector3; q: THREE.Quaternion; len: number; r: number; lvl: number; id: number }[] = [{ o: new THREE.Vector3(), q: new THREE.Quaternion(), len: bp.length[0], r: bp.radius[0], lvl: 0, id: 1 }];
  const leafAt = (o: THREE.Vector3, q: THREE.Quaternion, size: number) => {
    if (!leaf) return;
    for (const rot of [0, Math.PI / 2]) {
      const base = leaf.count, qq = q.clone().multiply(tmpQ.setFromAxisAngle(UP, rot)), n = new THREE.Vector3(0, 0, 1).applyQuaternion(qq);
      const c = [[-0.5, 1, 0, 1], [-0.5, 0, 0, 0], [0.5, 0, 1, 0], [0.5, 1, 1, 1]];
      for (const [x, y, u, w] of c) leaf.v(v.set(x * size, y * size, 0).applyQuaternion(qq).add(o), n, u, w);
      leaf.ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  };
  while (queue.length) {
    const b = queue.shift()!, R = rng(hash2(seed, b.id)), lvl = b.lvl;
    const nSec = bp.sections[lvl], nSeg = Math.max(3, bp.segments[lvl] - (lod ? 2 : 0)), secLen = b.len / nSec;
    const o = b.o.clone(), q = b.q.clone(), secs: Sec[] = [], first = bark.count; let vAcc = 0;
    for (let i = 0; i <= nSec; i++) {
      let r = b.r * (bp.evergreen && lvl === 0 ? 1 - i / nSec : 1 - bp.taper[lvl] * (i / nSec));
      if (i === nSec && lvl === top) r = Math.max(0.02, r * 0.15);
      if (lvl === 0 && i === 0) r *= 1.35; // root flare
      for (let j = 0; j <= nSeg; j++) {
        const a = (j / nSeg) * Math.PI * 2; nn.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q);
        bark.v(v.copy(nn).multiplyScalar(r).add(o), nn, j / nSeg, vAcc);
      }
      secs.push({ o: o.clone(), q: q.clone(), r });
      o.add(v.set(0, secLen, 0).applyQuaternion(q)); vAcc += secLen / (Math.PI * 2 * Math.max(0.3, b.r)) * 1.6;
      const g = Math.max(1, 1 / Math.sqrt(Math.max(0.05, r))) * bp.gnarl[lvl];
      q.multiply(tmpQ.setFromEuler(tmpE.set(R(g, -g), 0, R(g, -g)))).multiply(tmpQ.setFromAxisAngle(UP, bp.twist[lvl]));
      q.rotateTowards(qForce, Math.abs(bp.force) / Math.max(0.05, r) * (bp.force < 0 ? -1 : 1));
    }
    for (let i = 0; i < nSec; i++) for (let j = 0; j < nSeg; j++) {
      const a = first + i * (nSeg + 1) + j, c = a + nSeg + 1; bark.ix.push(a, c, a + 1, a + 1, c, c + 1);
    }
    const at = (t: number) => { const f = t * (secs.length - 1), k = Math.min(secs.length - 2, Math.floor(f)), al = f - k, A = secs[k], B = secs[k + 1];
      return { o: A.o.clone().lerp(B.o, al), q: A.q.clone().slerp(B.q, al), r: A.r + (B.r - A.r) * al }; };
    if (lvl < top) {
      const n = bp.children[lvl], off = R();
      for (let i = 0; i < n; i++) {
        const t = R(1, bp.start[lvl + 1]), s = at(t), ang = (bp.angle[lvl + 1] + R(8, -8)) * Math.PI / 180;
        const cq = s.q.clone().multiply(tmpQ.setFromAxisAngle(UP, Math.PI * 2 * (off + i / n) + R(0.3, -0.3))).multiply(new THREE.Quaternion().setFromAxisAngle(X, ang));
        const len = bp.length[lvl + 1] * (bp.evergreen ? 1 - t : 1) * R(1.15, 0.85);
        queue.push({ o: s.o, q: cq, len, r: bp.radius[lvl + 1] * s.r, lvl: lvl + 1, id: hash2(b.id, i + 1) });
      }
    } else if (bp.leaves) {
      const L = bp.leaves, n = lod ? Math.round(L.count * (bp.levels - top + 1) * 0.9) : L.count, sz = lod ? L.size * 1.55 : L.size, off = R();
      for (let i = 0; i < n; i++) {
        const t = R(1, L.start), s = at(t);
        const lq = s.q.clone().multiply(tmpQ.setFromAxisAngle(UP, Math.PI * 2 * (off + i / n))).multiply(new THREE.Quaternion().setFromAxisAngle(X, L.angle * Math.PI / 180));
        leafAt(s.o, lq, sz * R(1.3, 0.75));
      }
      leafAt(secs[secs.length - 1].o, secs[secs.length - 1].q, sz);
    }
  }
  return { bark, leaf };
}

// ------------------------------------------------------------------ coconut palm
function palm(seed: number, lod: number, burnt: boolean, bend: boolean): { bark: Geo; leaf: Geo } {
  const R = rng(seed), bark = new Geo(), leaf = new Geo();
  const Ht = 0.86, lean = bend ? R(0.34, 0.2) : R(0.12, 0.03), dir = R(Math.PI * 2), wig = R(6.28), r0 = 0.026;
  const nSec = lod ? 6 : 16, nSeg = lod ? 5 : 9;
  const cl = (t: number, out: THREE.Vector3) => out.set(Math.cos(dir) * lean * Math.pow(t, 1.7) * Ht + Math.sin(t * 5 + wig) * 0.008, t * Ht, Math.sin(dir) * lean * Math.pow(t, 1.7) * Ht + Math.cos(t * 4 + wig) * 0.008);
  const p = new THREE.Vector3(), p2 = new THREE.Vector3(), T = new THREE.Vector3(), q = new THREE.Quaternion(), nn = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i <= nSec; i++) {
    const t = i / nSec; cl(t, p); cl(Math.min(1, t + 0.01), p2); if (t >= 1) { cl(t - 0.01, T); T.subVectors(p, T); } else T.subVectors(p2, p); T.normalize(); q.setFromUnitVectors(UP, T);
    const r = r0 * (1 - 0.32 * t) * (1 + 0.7 * Math.max(0, 0.1 - t) / 0.1);
    for (let j = 0; j <= nSeg; j++) { const a = (j / nSeg) * Math.PI * 2; nn.set(Math.cos(a), 0, Math.sin(a)).applyQuaternion(q); bark.v(v.copy(nn).multiplyScalar(r).add(p), nn, j / nSeg, t * Ht / (Math.PI * 2 * r0) * 0.55); }
  }
  for (let i = 0; i < nSec; i++) for (let j = 0; j < nSeg; j++) { const a = i * (nSeg + 1) + j, c = a + nSeg + 1; bark.ix.push(a, c, a + 1, a + 1, c, c + 1); }
  const C = cl(1, new THREE.Vector3()).add(new THREE.Vector3(0, 0.005, 0));
  const nF = burnt ? (lod ? 5 : 8) : (lod ? 10 : 17), segs = lod ? 3 : 7;
  const d = new THREE.Vector3(), Tn = new THREE.Vector3(), S = new THREE.Vector3(), Nu = new THREE.Vector3(), pos = new THREE.Vector3(), pn = new THREE.Vector3(), off = R(6.28);
  for (let f = 0; f < nF; f++) {
    const tier = f % 3, az = off + (f / nF) * Math.PI * 2 + R(0.25, -0.25);
    const el = burnt ? R(-0.7, -1.2) : tier === 0 ? R(1.0, 0.65) : tier === 1 ? R(0.45, 0.1) : R(-0.05, -0.4);
    const L = (burnt ? 0.32 : 0.5) * (tier === 0 ? 0.8 : tier === 1 ? 1 : 1.05) * R(1.12, 0.9), W = L * (burnt ? 0.14 : 0.24), droop = burnt ? 0.15 : R(0.75, 0.45) * (tier === 0 ? 0.6 : 1);
    d.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az));
    const base = leaf.count;
    for (let k = 0; k <= segs; k++) {
      const s = k / segs, ds = Math.min(1, s + 0.02);
      pos.copy(C).addScaledVector(d, s * L).add(v.set(0, -droop * s * s * L, 0));
      pn.copy(C).addScaledVector(d, ds * L).add(v.set(0, -droop * ds * ds * L, 0));
      Tn.subVectors(pn, pos); if (Tn.lengthSq() < 1e-10) Tn.copy(d); Tn.normalize();
      S.crossVectors(Tn, UP); if (S.lengthSq() < 1e-6) S.set(1, 0, 0); S.normalize(); Nu.crossVectors(S, Tn).normalize();
      const w = W * Math.pow(Math.sin(Math.PI * (0.1 + 0.85 * s)), 0.7) * (1 - 0.3 * s) * (burnt ? 0.8 : 1), fold = w * 0.28;
      const out = v.subVectors(pos, C).normalize().multiplyScalar(0.6).add(Nu).add(new THREE.Vector3(0, 0.35, 0)).normalize();
      leaf.v(new THREE.Vector3().copy(pos).addScaledVector(S, -w).addScaledVector(Nu, -fold * 0.3), out, 0, s);
      leaf.v(new THREE.Vector3().copy(pos).addScaledVector(Nu, fold), out, 0.5, s);
      leaf.v(new THREE.Vector3().copy(pos).addScaledVector(S, w).addScaledVector(Nu, -fold * 0.3), out, 1, s);
    }
    for (let k = 0; k < segs; k++) { const a = base + k * 3, b = a + 3; leaf.ix.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2); }
  }
  return { bark, leaf };
}

/** Unit-height geometry (trunk base at the origin), widths pulled toward the kind's usual crown ratio. */
function finish(g: { bark: Geo; leaf: Geo | null }, ratio: number, crownNormals: boolean): ProcTree {
  const bark = g.bark.build(), leaf = g.leaf && g.leaf.count ? g.leaf.build() : null;
  const box = new THREE.Box3(); for (const x of [bark, leaf]) if (x) { x.computeBoundingBox(); box.union(x.boundingBox!); }
  const h = Math.max(1e-3, box.max.y), wid = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / h;
  const k = Math.min(1.3, Math.max(0.75, ratio / Math.max(0.05, wid)));
  for (const x of [bark, leaf]) if (x) { x.scale(k / h, 1 / h, k / h); x.computeBoundingSphere(); }
  if (leaf && crownNormals) { // round crown lighting: leaf normals point out of the crown centre (cards read as a volume)
    leaf.computeBoundingBox(); const c = leaf.boundingBox!.getCenter(new THREE.Vector3()), p = leaf.attributes.position as THREE.BufferAttribute, n = leaf.attributes.normal as THREE.BufferAttribute, v = new THREE.Vector3(), m = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).sub(c).normalize(); m.fromBufferAttribute(n, i).multiplyScalar(0.3).add(v).add(new THREE.Vector3(0, 0.25, 0)).normalize(); n.setXYZ(i, m.x, m.y, m.z); }
  }
  return { bark, leaf };
}

const cache = new Map<string, ProcTree>();
/** One seeded tree shape (lod 0 = near, 1 = far). Cached per kind/seed/lod/burnt. */
export function procTree(kind: ProcKind, seed: number, lod: number, burnt: boolean): ProcTree {
  const key = kind + ':' + seed + ':' + lod + (burnt ? 'b' : '');
  let t = cache.get(key);
  if (!t) {
    t = kind === 'palm' || kind === 'palmb' ? finish(palm(seed, lod, burnt, kind === 'palmb'), kind === 'palmb' ? 1.05 : 0.95, false)
      : finish(grow(kind, seed, lod), P[kind].ratio, true);
    cache.set(key, t);
  }
  return t;
}

// ------------------------------------------------------------------ textures (original, drawn on a canvas)
function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; }
type LeafTex = 'broad' | 'jungle' | 'pine' | 'frond' | 'palmbark';
function drawLeaf(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, wid: number, col: string, rib: string) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(wid, -len * 0.45, 0, -len); ctx.quadraticCurveTo(-wid, -len * 0.45, 0, 0); ctx.fill();
  ctx.strokeStyle = rib; ctx.lineWidth = Math.max(1, wid * 0.12); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len * 0.9); ctx.stroke(); ctx.restore();
}
function makeTex(name: LeafTex): THREE.Texture {
  const R = rng(name.length * 7919 + 3);
  let cv: HTMLCanvasElement;
  if (name === 'frond') { // pinnate coconut frond: rachis up the middle, leaflets sweeping toward the tip (v=0 base, v=1 tip)
    const [c, x] = canvas(128, 512); cv = c;
    x.lineCap = 'round';
    for (let t = 0.03; t < 0.985; t += 0.012) for (const side of [-1, 1]) {
      const y = 512 * (1 - t), l = 62 * Math.pow(Math.sin(Math.PI * (0.06 + 0.94 * t)), 0.5) * (1 - 0.25 * t) * R(1.05, 0.88), a = R(0.75, 0.55);
      const hue = R(98, 78), li = R(38, 24);
      x.strokeStyle = 'hsl(' + hue + ',' + R(55, 38) + '%,' + li + '%)'; x.lineWidth = R(4.2, 2.8);
      x.beginPath(); x.moveTo(64, y); x.quadraticCurveTo(64 + side * l * 0.6, y - l * a * 0.35, 64 + side * l * Math.cos(a * 0.6), y - l * a * 0.75); x.stroke();
    }
    x.strokeStyle = '#9a9a52'; x.lineWidth = 5; x.beginPath(); x.moveTo(64, 512); x.lineTo(64, 4); x.stroke();
  } else if (name === 'palmbark') { // grey-brown ringed coconut trunk
    const [c, x] = canvas(128, 256); cv = c;
    x.fillStyle = '#857a69'; x.fillRect(0, 0, 128, 256);
    for (let i = 0; i < 260; i++) { x.fillStyle = 'rgba(' + (R(1) < 0.5 ? '60,52,44' : '170,160,140') + ',' + R(0.25, 0.08) + ')'; x.fillRect(R(128), R(256), R(3, 1), R(40, 8)); }
    for (let y = 0; y < 256; y += 32) { const o = R(6, -6); x.fillStyle = 'rgba(52,44,36,0.75)'; x.fillRect(0, y + o + 10, 128, 4); x.fillStyle = 'rgba(190,178,156,0.35)'; x.fillRect(0, y + o + 14, 128, 3); }
  } else if (name === 'pine') { // needle spray
    const [c, x] = canvas(256, 256); cv = c;
    x.strokeStyle = '#4a3a28'; x.lineWidth = 4; x.beginPath(); x.moveTo(128, 256); x.lineTo(128, 20); x.stroke();
    for (let i = 0; i < 260; i++) { const t = R(0.95, 0.05), y = 256 - t * 236, side = R(1) < 0.5 ? -1 : 1, l = R(70, 35) * (1 - t * 0.5), a = R(1.1, 0.5);
      x.strokeStyle = 'hsl(' + R(130, 105) + ',' + R(45, 30) + '%,' + R(30, 18) + '%)'; x.lineWidth = R(2.2, 1.2); x.beginPath(); x.moveTo(128, y); x.lineTo(128 + side * l * Math.sin(a), y - l * Math.cos(a)); x.stroke(); }
  } else { // broadleaf cluster on a twig (jungle: fewer, bigger, glossier leaves)
    const big = name === 'jungle', [c, x] = canvas(256, 256); cv = c;
    x.strokeStyle = '#4b3a2a'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(128, 256); x.quadraticCurveTo(122, 170, 130, 90); x.stroke();
    const n = big ? 16 : 34;
    for (let i = 0; i < n; i++) {
      const ang = R(Math.PI * 2), rr = Math.sqrt(R(1)) * (big ? 70 : 82), cx = 128 + Math.cos(ang) * rr, cy = 112 + Math.sin(ang) * rr * 0.9;
      const hue = big ? R(122, 98) : R(108, 80), li = R(big ? 40 : 46, big ? 24 : 28);
      drawLeaf(x, cx, cy, Math.atan2(cy - 150, cx - 128) + Math.PI / 2 + R(0.5, -0.5), big ? R(78, 54) : R(52, 34), big ? R(26, 18) : R(16, 11),
        'hsl(' + hue + ',' + R(55, 35) + '%,' + li + '%)', 'hsla(' + (hue - 10) + ',40%,' + (li + 14) + '%,0.7)');
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (name === 'palmbark') t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const texs = new Map<string, THREE.Texture>();
const tex = (n: LeafTex) => texs.get(n) ?? texs.set(n, makeTex(n)).get(n)!;
let barkMaps: [THREE.Texture, THREE.Texture] | null = null;
function bark(): [THREE.Texture, THREE.Texture] {
  if (!barkMaps) {
    const L = new THREE.TextureLoader(), m = L.load(assetUrl('assets/tex/bark.webp')), n = L.load(assetUrl('assets/tex/bark_n.webp'));
    for (const t of [m, n]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; } m.colorSpace = THREE.SRGBColorSpace; barkMaps = [m, n];
  }
  return barkMaps;
}

const mats = new Map<string, THREE.Material>();
/** detail: 2 = PBR + bark normal map, 1 = PBR, 0 = Lambert (low / slow phones). Burnt = charred tint (same as the GLB flora). */
export function procMaterial(part: ProcPart, kind: ProcKind, detail: number, burnt: boolean): THREE.Material {
  const palmy = kind === 'palm' || kind === 'palmb', key = part + ':' + (part === 'leaf' ? kind : palmy ? 'palm' : 'tree') + ':' + detail + (burnt ? 'b' : '');
  let m = mats.get(key);
  if (m) return m;
  if (part === 'bark') {
    const [bm, bn] = bark(), map = palmy ? tex('palmbark') : bm;
    m = detail === 0 ? new THREE.MeshLambertMaterial({ map })
      : new THREE.MeshStandardMaterial({ map, normalMap: detail >= 2 && !palmy ? bn : null, roughness: 0.95, metalness: 0, envMapIntensity: 0.5 });
  } else {
    const map = tex(palmy ? 'frond' : kind === 'pine' ? 'pine' : kind === 'jungle' ? 'jungle' : 'broad');
    m = detail === 0 ? new THREE.MeshLambertMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.72, metalness: 0, envMapIntensity: 0.55 });
  }
  const leafy = part === 'leaf';
  m.onBeforeCompile = (sh) => {
    // leaves: keep the crown-outward normal on both faces (no back-face flip) so cards don't go dark from behind
    if (leafy) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g, '').replace(/nonPerturbedNormal \*= faceDirection;/g, ''));
    if (burnt) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.62, 0.47, 0.36);');
  };
  m.customProgramCacheKey = () => 'proc' + (leafy ? 'L' : 'B') + (burnt ? 'b' : '');
  m.name = 'proc_' + key; mats.set(key, m);
  return m;
}
