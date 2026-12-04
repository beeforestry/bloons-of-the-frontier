// =============================================================================
// t134 THE ESPLANADE: the great lawn in front of El Morro, as on the real site. Traced from the NOAA aerial the map
// already drapes (public domain): the long promenade from the old city to the fort, the paved D-shaped forecourt at the
// edge of the moat, and the walk over the moat to the sally port. The paths are their own draped strips (smooth edges,
// paved texture, a brick curb) laid over the terrain. In daytime a few kites fly over the lawn; flying kites on the
// esplanade is what the place is known for. Geometry and the kite canvases are original.
// =============================================================================
import * as THREE from 'three';
import { assetUrl } from '../assetUrl';

type P2 = [number, number];
/** Map px (El Morro: 0.125 m/px). Promenade centre line + width (m), forecourt circle, moat walk. */
export const ESPLANADE = {
  promenade: { pts: [[0, 1455], [520, 1508], [1000, 1548], [1480, 1575], [1812, 1584]] as P2[], w: 6.0 },
  forecourt: { c: [1900, 1562] as P2, r: 12.0 },
  bridge: { pts: [[1990, 1588], [2140, 1597], [2296, 1607]] as P2[], w: 3.6 },
  kites: [[900, 1250], [1300, 1900], [600, 1750], [1500, 1350]] as P2[],
};

const TL = new THREE.TextureLoader();
function tex(n: string, rep = true) { const t = TL.load(assetUrl(`assets/tex/${n}.webp`)); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }

/** A strip draped on the terrain along a polyline: `n` vertices across, sampled every ~0.8 m along. */
function drape(pts: P2[], w0: number, w1: number, h: (x: number, y: number) => number, S: number, lift: number, uvScale: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; const N = 5; let along = 0, rows = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], L = Math.hypot(bx - ax, by - ay) * S, nx = -(by - ay) / (L / S), ny = (bx - ax) / (L / S);
    const steps = Math.max(1, Math.ceil(L / 0.8));
    for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
      const t = k / steps, cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t, s = along + L * t;
      for (let j = 0; j < N; j++) {
        const o = (w0 + (w1 - w0) * (j / (N - 1))) / S, x = cx + nx * o, y = cy + ny * o;
        pos.push(x * S, h(x, y) + lift, y * S); uv.push((o * S) / uvScale, s / uvScale);
      }
      if (rows > 0) for (let j = 0; j < N - 1; j++) { const a = (rows - 1) * N + j, b = a + 1, c = a + N, d = c + 1; idx.push(a, b, c, b, d, c); }
      rows++;
    }
    along += L;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A disc (or ring r0..r1) draped on the terrain. */
export function disc(c: P2, r0: number, r1: number, h: (x: number, y: number) => number, S: number, lift: number, uvScale: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], A = 48, R = r0 > 0 ? 2 : 8;
  for (let i = 0; i <= R; i++) for (let a = 0; a <= A; a++) {
    const r = r0 + ((r1 - r0) * i) / R, th = (a / A) * Math.PI * 2, x = c[0] + (Math.cos(th) * r) / S, y = c[1] + (Math.sin(th) * r) / S;
    pos.push(x * S, h(x, y) + lift, y * S); uv.push((x * S) / uvScale, (y * S) / uvScale);
  }
  for (let i = 0; i < R; i++) for (let a = 0; a < A; a++) { const p = i * (A + 1) + a, q = p + A + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function kiteTex(seed: number) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d')!;
  const pal = [['#e63b2e', '#ffd23f', '#1d6fd1'], ['#14a37f', '#ffffff', '#f2652c'], ['#7b2cbf', '#ffbe0b', '#3a86ff'], ['#ff006e', '#fb5607', '#ffbe0b']][seed % 4];
  c.beginPath(); c.moveTo(64, 0); c.lineTo(128, 52); c.lineTo(64, 128); c.lineTo(0, 52); c.closePath(); c.clip();
  c.fillStyle = pal[0]; c.fillRect(0, 0, 64, 52); c.fillStyle = pal[1]; c.fillRect(64, 0, 64, 52); c.fillStyle = pal[2]; c.fillRect(0, 52, 64, 76); c.fillStyle = pal[0]; c.fillRect(64, 52, 64, 76);
  c.strokeStyle = 'rgba(40,25,10,0.8)'; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 0); c.lineTo(64, 128); c.moveTo(0, 52); c.lineTo(128, 52); c.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Esplanade {
  readonly group = new THREE.Group();
  private kites: { o: THREE.Group; tail: THREE.Mesh; base: THREE.Vector3; ph: number; line: THREE.Line; anchor: THREE.Vector3 }[] = [];
  private t = 0;
  constructor(h: (x: number, y: number) => number, S: number, night: boolean) {
    this.group.name = 'esplanade';
    const pave = new THREE.MeshStandardMaterial({ map: tex('mr_deck'), color: 0xf2ece2, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const curb = new THREE.MeshStandardMaterial({ map: tex('mr_brick'), color: 0xc7a596, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, name: string) => { const o = new THREE.Mesh(g, m); o.name = name; o.receiveShadow = true; this.group.add(o); };
    const E = ESPLANADE;
    for (const [pts, w, name] of [[E.promenade.pts, E.promenade.w, 'promenade'], [E.bridge.pts, E.bridge.w, 'moat_walk']] as [P2[], number, string][]) {
      add(drape(pts, -w / 2, w / 2, h, S, 0.05, 2.5), pave, name);
      add(drape(pts, -w / 2 - 0.3, -w / 2 + 0.02, h, S, 0.07, 1.2), curb, name + '_curb');
      add(drape(pts, w / 2 - 0.02, w / 2 + 0.3, h, S, 0.07, 1.2), curb, name + '_curb');
    }
    add(disc(E.forecourt.c, 0, E.forecourt.r, h, S, 0.05, 2.5), pave, 'forecourt');
    add(disc(E.forecourt.c, E.forecourt.r - 0.02, E.forecourt.r + 0.35, h, S, 0.07, 1.2), curb, 'forecourt_curb');
    if (night) return;
    // kites: diamond + ribbon tail, ~35-55 m up, string down to a flyer's spot on the lawn
    E.kites.forEach(([x, y], i) => {
      const o = new THREE.Group(), k = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: kiteTex(i), side: THREE.DoubleSide, transparent: true, alphaTest: 0.3 }));
      o.add(k); const tg = new THREE.PlaneGeometry(0.12, 4.2, 1, 12).translate(0, -2.9, 0);
      const tail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: [0xffd23f, 0xf2652c, 0x3a86ff, 0xffbe0b][i % 4], side: THREE.DoubleSide })); o.add(tail);
      const anchor = new THREE.Vector3(x * S, h(x, y) + 1.2, y * S), base = anchor.clone().add(new THREE.Vector3(-8 - i * 3, 22 + i * 4, 5 - i * 4));
      const lg = new THREE.BufferGeometry().setFromPoints([anchor, base]), line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xeeeeee, transparent: true, opacity: 0.45 }));
      o.position.copy(base); this.group.add(o, line); this.kites.push({ o, tail, base, ph: i * 1.7, line, anchor });
    });
  }
  update(dt: number) {
    if (!this.kites.length) return; this.t += dt;
    for (const k of this.kites) {
      const t = this.t + k.ph;
      k.o.position.set(k.base.x + Math.sin(t * 0.37) * 2.2, k.base.y + Math.sin(t * 0.53) * 1.4, k.base.z + Math.cos(t * 0.29) * 1.8);
      k.o.rotation.set(0.25 + Math.sin(t * 0.9) * 0.12, 0.6, Math.sin(t * 0.7) * 0.35);
      const p = k.tail.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, (i % 2 ? 0.04 : -0.04) + Math.sin(t * 4 + y * 2.2) * 0.12 * -y); } p.needsUpdate = true;
      const lp = k.line.geometry.attributes.position as THREE.BufferAttribute; lp.setXYZ(1, k.o.position.x, k.o.position.y, k.o.position.z); lp.needsUpdate = true;
    }
  }
}
