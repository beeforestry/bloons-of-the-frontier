// =============================================================================
// t134 THE ESPLANADE: the great lawn in front of El Morro, as on the real site. Traced from the NOAA aerial the map
// already drapes (public domain): the long promenade from the old city to the fort, the paved D-shaped forecourt at the
// edge of the moat, and the walk over the moat to the sally port. The paths are their own draped strips (smooth edges,
// paved texture, a brick curb) laid over the terrain. In daytime a few kites fly over the lawn; flying kites on the
// esplanade is what the place is known for. Geometry and the kite canvases are original.
// =============================================================================
import * as THREE from 'three';
import { assetUrl } from '../assetUrl';
import { GATE, onBridge } from './morroGate';

type P2 = [number, number];
/** Map px (El Morro: 0.125 m/px). Promenade centre line + width (m), forecourt circle, moat walk. */
export const ESPLANADE = {
  promenade: { pts: [[0, 1455], [520, 1508], [1000, 1548], [1480, 1575], [1812, 1584]] as P2[], w: 6.0 },
  forecourt: { c: [1900, 1562] as P2, r: 12.0 },
  /** from the forecourt to the stone bridge (morroGate.ts) */ bridge: { pts: [[1974, GATE.y], [GATE.x0 + 4, GATE.y]] as P2[], w: 5 },
  kites: [[900, 1250], [1300, 1900], [600, 1750], [1500, 1350]] as P2[],
  /** green park benches seen on the aerial: a ring of four on the lawn + a few along the promenade (x, y, yaw toward the seat front) */
  benchRing: { c: [1205, 1402] as P2, r: 5.6, n: 4, a0: 0.55 },
  benches: [[1110, 1492], [1172, 1494], [1228, 1498]] as P2[],
};

/** t208: is this map point on El Morro's paved promenade, forecourt or moat walk (kerbs included)? No grass blades there. */
export function onPromenade(x: number, y: number, S: number): boolean {
  if (onBridge(x, y)) return true;
  const E = ESPLANADE; if (Math.hypot(x - E.forecourt.c[0], y - E.forecourt.c[1]) * S < E.forecourt.r + 0.5) return true;
  for (const { pts, w } of [E.promenade, E.bridge]) for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    if (Math.hypot(x - ax - dx * t, y - ay - dy * t) * S < w / 2 + 0.45) return true;
  }
  return false;
}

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
  constructor(h: (x: number, y: number) => number, S: number, night: boolean, kites = false) {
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
    this.furniture(h, S, night);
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
  /** t134: visitors' furniture — green slatted benches on concrete feet, black cast-iron lamp posts along the promenade
   *  (lanterns glow at night), and a few litter bins. */
  private furniture(h: (x: number, y: number) => number, S: number, night: boolean) {
    const E = ESPLANADE, green = new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.6 }), conc = new THREE.MeshStandardMaterial({ color: 0x9d9890, roughness: 0.9 });
    const iron = new THREE.MeshStandardMaterial({ color: 0x18191b, roughness: 0.5, metalness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xfff1cc, emissive: night ? 0xffc46b : 0x000000, emissiveIntensity: night ? 2.2 : 0, roughness: 0.2, transparent: true, opacity: night ? 1 : 0.55 });
    const parts: [THREE.BufferGeometry, THREE.Material][] = [];
    const bench = () => { const g: [THREE.BufferGeometry, THREE.Material][] = [];
      for (let i = 0; i < 4; i++) g.push([new THREE.BoxGeometry(1.8, 0.04, 0.09).translate(0, 0.45, -0.2 + i * 0.12), green]);           // seat slats
      for (let i = 0; i < 3; i++) g.push([new THREE.BoxGeometry(1.8, 0.09, 0.035).translate(0, 0.6 + i * 0.13, 0.27 + i * 0.02), green]); // back slats
      for (const x of [-0.75, 0.75]) g.push([new THREE.BoxGeometry(0.12, 0.45, 0.55).translate(x, 0.225, 0.02), conc]);                // feet
      return g; };
    const place = (g: [THREE.BufferGeometry, THREE.Material][], x: number, y: number, yaw: number) => { const m = new THREE.Matrix4().makeTranslation(x * S, h(x, y), y * S).multiply(new THREE.Matrix4().makeRotationY(yaw)); for (const [geo, mat] of g) parts.push([geo.clone().applyMatrix4(m), mat]); };
    const R = E.benchRing; for (let i = 0; i < R.n; i++) { const a = R.a0 + (i / R.n) * Math.PI * 2, x = R.c[0] + (Math.cos(a) * R.r) / S, y = R.c[1] + (Math.sin(a) * R.r) / S; place(bench(), x, y, -a - Math.PI / 2); }
    // promenade: benches face the path; lamp posts every ~32 m on the north side; bins by some benches
    const P = E.promenade.pts, w = E.promenade.w; let along = 0, nextLamp = 6, nextBench = 22, side = 1;
    for (let i = 1; i < P.length; i++) {
      const [ax, ay] = P[i - 1], [bx, by] = P[i], L = Math.hypot(bx - ax, by - ay) * S, ux = (bx - ax) / (L / S), uy = (by - ay) / (L / S), nx = -uy, ny = ux, yaw = -Math.atan2(uy, ux);
      while (nextLamp < along + L) { const t = (nextLamp - along) / L, cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t, x = cx - (nx * (w / 2 + 0.7)) / S, y = cy - (ny * (w / 2 + 0.7)) / S;
        place([[new THREE.CylinderGeometry(0.09, 0.14, 3.6, 8).translate(0, 1.8, 0), iron], [new THREE.CylinderGeometry(0.2, 0.24, 0.35, 8).translate(0, 0.17, 0), iron],
          [new THREE.CylinderGeometry(0.22, 0.13, 0.5, 6).translate(0, 3.95, 0), glass], [new THREE.ConeGeometry(0.3, 0.3, 6).translate(0, 4.35, 0), iron], [new THREE.SphereGeometry(0.05, 6, 4).translate(0, 4.53, 0), iron]], x, y, 0);
        this.lamps.push(new THREE.Vector3(x * S, h(x, y) + 3.95, y * S));
        nextLamp += 32; }
      while (nextBench < along + L) { const t = (nextBench - along) / L, cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t, o = (w / 2 + 1.4) * side, x = cx + (nx * o) / S, y = cy + (ny * o) / S;
        place(bench(), x, y, yaw + (side > 0 ? Math.PI : 0));
        if (side < 0) place([[new THREE.CylinderGeometry(0.28, 0.25, 0.9, 10).translate(1.4, 0.45, 0), green], [new THREE.CylinderGeometry(0.3, 0.3, 0.06, 10).translate(1.4, 0.92, 0), iron]], x, y, yaw);
        nextBench += 58; side = -side; }
      along += L;
    }
    for (const [x, y] of E.benches) place(bench(), x, y, Math.PI);
    // merge per material
    const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>(); for (const [g, m] of parts) (byMat.get(m) ?? byMat.set(m, []).get(m)!).push(g.index ? g.toNonIndexed() : g);
    for (const [m, gs] of byMat) { const pos: number[] = [], nor: number[] = []; for (const g of gs) { pos.push(...(g.attributes.position.array as Float32Array)); nor.push(...(g.attributes.normal.array as Float32Array)); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; o.name = 'esplanade_furniture'; this.group.add(o); }
    this.glass = glass;
    if (night && this.lamps.length) { // warm glow halos (sprites, no lights: cheap)
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!, gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,210,140,1)'); gr.addColorStop(0.3, 'rgba(255,170,80,0.35)'); gr.addColorStop(1, 'rgba(255,150,60,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
      const sm = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
      for (const p of this.lamps) { const sp = new THREE.Sprite(sm); sp.position.copy(p); sp.scale.setScalar(2.6); this.group.add(sp); }
    }
    this.group.userData.lamps = night ? this.lamps.length : 0;
  }
  /** the lanterns (metres) and their glass: t271 lights them */ readonly lamps: THREE.Vector3[] = []; glass: THREE.MeshStandardMaterial | null = null;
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
